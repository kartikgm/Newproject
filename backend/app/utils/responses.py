from flask import jsonify


def success_response(data=None, message=None, status_code=200, meta=None):
    payload = {"success": True}
    if message is not None:
        payload["message"] = message
    if data is not None:
        payload["data"] = data
    if meta is not None:
        payload["meta"] = meta
    return jsonify(payload), status_code


def error_response(message, status_code=400, code=None, details=None):
    payload = {
        "success": False,
        "error": {
            "message": message,
            "code": code or f"HTTP_{status_code}",
        },
    }
    if details is not None:
        payload["error"]["details"] = details
    return jsonify(payload), status_code


def paginated_response(items, pagination, item_serializer=None):
    serialized = [item_serializer(item) for item in items] if item_serializer else items
    return success_response(
        data=serialized,
        meta={
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total": pagination.total,
            "pages": pagination.pages,
            "has_next": pagination.has_next,
            "has_prev": pagination.has_prev,
        },
    )
