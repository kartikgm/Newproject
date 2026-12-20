import io
import os
import uuid

import boto3
from botocore.exceptions import BotoCoreError, ClientError
from flask import current_app
from PIL import Image, UnidentifiedImageError


class StorageError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


FORMAT_TO_EXT = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}


def validate_and_read_image(file_storage) -> tuple[bytes, str, str]:
    if file_storage is None or not file_storage.filename:
        raise StorageError("Image file is required.", 400)

    filename = file_storage.filename
    if "." not in filename:
        raise StorageError("Image file must have a valid extension.", 400)
    ext = filename.rsplit(".", 1)[1].lower()
    allowed = current_app.config.get("ALLOWED_IMAGE_EXTENSIONS", {"jpg", "jpeg", "png", "webp"})
    if ext not in allowed:
        raise StorageError("Unsupported image type. Allowed: jpg, jpeg, png, webp.", 400)

    raw_bytes = file_storage.read()
    max_bytes = current_app.config.get("MAX_IMAGE_SIZE_BYTES", 5 * 1024 * 1024)
    if not raw_bytes:
        raise StorageError("Uploaded image file is empty.", 400)
    if len(raw_bytes) > max_bytes:
        raise StorageError(f"Image exceeds maximum size of {max_bytes // (1024 * 1024)} MB.", 400)

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.verify()
        detected_format = (img.format or "").upper()
    except (UnidentifiedImageError, OSError, SyntaxError):
        raise StorageError("Uploaded file is not a valid image.", 400)

    if detected_format not in FORMAT_TO_EXT:
        raise StorageError("Unsupported image binary format. Allowed: JPEG, PNG, WEBP.", 400)

    canonical_ext, content_type = FORMAT_TO_EXT[detected_format]
    return raw_bytes, canonical_ext, content_type


def upload_vendor_image(file_storage, vendor_id: int, subfolder: str = "menu") -> tuple[str, str]:
    raw_bytes, ext, content_type = validate_and_read_image(file_storage)
    safe_subfolder = "logo" if subfolder == "logo" else "menu"
    object_key = f"vendors/{int(vendor_id)}/{safe_subfolder}/{uuid.uuid4().hex}.{ext}"

    backend = current_app.config.get("STORAGE_BACKEND", "local")
    if backend == "s3":
        bucket = current_app.config.get("AWS_S3_MEDIA_BUCKET")
        if not bucket:
            raise StorageError("S3 media bucket is not configured.", 500)
        try:
            s3 = boto3.client("s3", region_name=current_app.config.get("AWS_REGION", "ap-south-1"))
            s3.put_object(
                Bucket=bucket,
                Key=object_key,
                Body=raw_bytes,
                ContentType=content_type,
                ServerSideEncryption="AES256",
            )
        except (BotoCoreError, ClientError) as exc:
            raise StorageError(f"Failed to store image in S3: {exc}", 502)
        return object_key, get_image_access_url(object_key)

    # Local secure storage outside static folder, served via /api/media/<key>
    base_dir = os.path.abspath(current_app.config.get("LOCAL_UPLOAD_DIR", "uploads"))
    dest_path = os.path.abspath(os.path.join(base_dir, object_key))
    if not dest_path.startswith(base_dir + os.sep):
        raise StorageError("Invalid target path.", 400)
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    with open(dest_path, "wb") as f:
        f.write(raw_bytes)

    return object_key, f"/api/media/{object_key}"


def get_image_access_url(object_key: str | None) -> str | None:
    if not object_key:
        return None
    backend = current_app.config.get("STORAGE_BACKEND", "local")
    if backend == "s3":
        bucket = current_app.config.get("AWS_S3_MEDIA_BUCKET")
        if not bucket:
            return None
        try:
            s3 = boto3.client("s3", region_name=current_app.config.get("AWS_REGION", "ap-south-1"))
            return s3.generate_presigned_url(
                "get_object",
                Params={"Bucket": bucket, "Key": object_key},
                ExpiresIn=current_app.config.get("AWS_S3_PRESIGNED_EXPIRY_SECONDS", 3600),
            )
        except (BotoCoreError, ClientError):
            return None
    return f"/api/media/{object_key}"


def delete_stored_image(object_key: str | None) -> None:
    if not object_key:
        return
    backend = current_app.config.get("STORAGE_BACKEND", "local")
    if backend == "s3":
        bucket = current_app.config.get("AWS_S3_MEDIA_BUCKET")
        if not bucket:
            return
        try:
            s3 = boto3.client("s3", region_name=current_app.config.get("AWS_REGION", "ap-south-1"))
            s3.delete_object(Bucket=bucket, Key=object_key)
        except (BotoCoreError, ClientError):
            current_app.logger.warning("Failed to delete S3 object %s", object_key)
        return

    base_dir = os.path.abspath(current_app.config.get("LOCAL_UPLOAD_DIR", "uploads"))
    target_path = os.path.abspath(os.path.join(base_dir, object_key))
    if target_path.startswith(base_dir + os.sep) and os.path.isfile(target_path):
        try:
            os.remove(target_path)
        except OSError:
            current_app.logger.warning("Failed to delete local image %s", object_key)
