import React, { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import { vendorService } from "../../services/vendorService";
import { extractErrorMessage, formatCurrency } from "../../utils/format";

export default function VendorReportsPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    vendorService
      .getSalesReport()
      .then(setReport)
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading sales reports..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div>
      <h3 className="fw-bold mb-1">Vendor Sales Reports</h3>
      <p className="text-muted small mb-4">Verified revenue and item performance calculated from database orders</p>

      <div className="row g-3 mb-4">
        <div className="col-md-6">
          <div className="sfc-stat-card">
            <div className="text-muted small">Completed Revenue</div>
            <div className="fs-3 fw-bold text-success">{formatCurrency(report?.completed_revenue ?? 0)}</div>
          </div>
        </div>
        <div className="col-md-6">
          <div className="sfc-stat-card">
            <div className="text-muted small">Active Order Pipeline Value</div>
            <div className="fs-3 fw-bold text-primary">{formatCurrency(report?.active_pipeline_value ?? 0)}</div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-6">
          <h5 className="fw-bold mb-3">Top Selling Items</h5>
          {(report?.top_items || []).length === 0 ? (
            <EmptyState title="No sales data yet" description="Top selling items will appear after orders are placed." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Item</th>
                    <th>Units</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {report.top_items.map((row) => (
                    <tr key={row.item_name}>
                      <td className="fw-semibold">{row.item_name}</td>
                      <td>{row.units_sold}</td>
                      <td>{formatCurrency(row.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="col-lg-6">
          <h5 className="fw-bold mb-3">Orders by Status</h5>
          {(report?.status_breakdown || []).length === 0 ? (
            <EmptyState title="No orders recorded" description="Order breakdown will populate from real orders." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Status</th>
                    <th>Count</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {report.status_breakdown.map((row) => (
                    <tr key={row.status}>
                      <td><StatusBadge status={row.status} /></td>
                      <td>{row.order_count}</td>
                      <td>{formatCurrency(row.amount)}</td>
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
