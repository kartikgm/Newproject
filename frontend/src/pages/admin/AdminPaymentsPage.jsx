import React, { useCallback, useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import ToastBanner from "../../components/ToastBanner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatCurrency, formatDateTime } from "../../utils/format";

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [alert, setAlert] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await adminService.getPayments({ per_page: 100 });
      setPayments(res.data || []);
    } catch (err) {
      if (!silent) setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load({ silent: true });
    const timer = setInterval(() => load({ silent: true }), 10000);
    return () => clearInterval(timer);
  }, [load]);

  const handleCollect = async (id) => {
    try {
      await adminService.collectCashPayment(id);
      setAlert({ type: "success", message: "Demo cash payment marked as collected." });
      await load({ silent: true });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  if (loading) return <LoadingSpinner label="Loading demo payment history..." />;

  const totalTx = payments.length;
  const successTx = payments.filter((p) => p.status === "SUCCESS").length;
  const failedTx = payments.filter((p) => p.status === "FAILED").length;
  const totalAmount = payments
    .filter((p) => p.status === "SUCCESS")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <div>
          <h3 className="fw-bold mb-1 d-inline-flex align-items-center gap-2">
            Demo Payment History
            <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle fs-6">
              DEMO DATA
            </span>
          </h3>
          <p className="text-muted small mb-0">
            Simulated payment records only — no real money or external payment gateway is involved.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm sfc-btn-outline-clean px-3"
          disabled={refreshing}
          onClick={() => load({ silent: false })}
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="small text-muted">Total Demo Transactions</div>
            <div className="fs-2 fw-bold mt-1">{totalTx}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="small text-muted">Successful Demo Payments</div>
            <div className="fs-2 fw-bold text-success mt-1">{successTx}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="small text-muted">Failed Demo Payments</div>
            <div className="fs-2 fw-bold text-danger mt-1">{failedTx}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="small text-muted">Total Simulated Amount</div>
            <div className="fs-3 fw-bold text-success mt-1">{formatCurrency(totalAmount)}</div>
            <div className="small text-muted">DEMO DATA — Not real revenue</div>
          </div>
        </div>
      </div>

      {payments.length === 0 ? (
        <EmptyState
          title="No demo payment records yet"
          description="Simulated payments will appear here after customers pay accepted orders."
        />
      ) : (
        <div className="sfc-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Demo Reference</th>
                  <th>Order / Sub-Order</th>
                  <th>Customer</th>
                  <th>Vendor</th>
                  <th>Method</th>
                  <th>Amount (Demo)</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="fw-semibold small">{p.transaction_reference}</td>
                    <td className="small">
                      <div className="fw-semibold">{p.order_number}</div>
                      {p.vendor_order_number && (
                        <div className="text-muted">{p.vendor_order_number}</div>
                      )}
                    </td>
                    <td className="small">{p.customer_name || "—"}</td>
                    <td className="small">{p.vendor_name || "—"}</td>
                    <td className="small">{String(p.payment_method || "").replaceAll("_", " ")}</td>
                    <td className="fw-semibold">{formatCurrency(p.amount)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td className="small text-muted">{formatDateTime(p.paid_at || p.created_at)}</td>
                    <td>
                      {p.payment_method === "CASH_ON_PICKUP" && p.status === "PENDING" && (
                        <button type="button" className="btn btn-sm btn-success" onClick={() => handleCollect(p.id)}>
                          Mark Collected
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
