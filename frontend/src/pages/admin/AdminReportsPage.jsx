import React, { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatCurrency } from "../../utils/format";

export default function AdminReportsPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    adminService
      .getSalesReport()
      .then(setReport)
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading platform analytics..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div>
      <h3 className="fw-bold mb-1">Platform Sales & Analytics</h3>
      <p className="text-muted small mb-4">Aggregated strictly from actual database orders and payments</p>

      <div className="row g-4">
        <div className="col-lg-6">
          <h5 className="fw-bold mb-3">Sales by Vendor Stall</h5>
          {(report?.vendor_sales || []).length === 0 ? (
            <EmptyState title="No vendor sales data" description="Approve vendors and receive orders to generate reports." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Stall</th>
                    <th>Sub-Orders</th>
                    <th>Gross Volume</th>
                  </tr>
                </thead>
                <tbody>
                  {report.vendor_sales.map((v) => (
                    <tr key={v.vendor_id}>
                      <td className="fw-semibold">{v.stall_name}</td>
                      <td>{v.order_count}</td>
                      <td>{formatCurrency(v.gross_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="col-lg-6">
          <h5 className="fw-bold mb-3">Payment Method Breakdown</h5>
          {(report?.payment_breakdown || []).length === 0 ? (
            <EmptyState title="No payments yet" description="Payment summaries appear once orders are placed." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Count</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {report.payment_breakdown.map((p, idx) => (
                    <tr key={idx}>
                      <td className="small fw-semibold">{p.payment_method}</td>
                      <td><StatusBadge status={p.status} /></td>
                      <td>{p.count}</td>
                      <td>{formatCurrency(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
