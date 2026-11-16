import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import SlotChangeStatus from "../../components/common/SlotChangeRequests/SlotChangeStatus";
import { AdminCard, PageHeading } from "../../components/administrator/ui";
import { studentService } from "../../services/studentService";
import { formatStudentType } from "../../utils/formatUtils";
import "../../components/common/SlotChangeRequests/slotChangeRequests.css";
import "../../components/common/SlotChangeRequests/slotChangeStatus.css";
import "../../components/common/ExtraHours/extraHours.css";
import "./pendingWorkDashboard.css";

const GROUP_OPTIONS = [
  { label: "All", value: "all" },
  { label: "Student Type", value: "studentType" },
  { label: "Request Type", value: "requestType" },
  { label: "Advisor", value: "advisor" },
];

export default function PendingWorkDashboard() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [groupBy, setGroupBy] = useState("all");
  const navigate = useNavigate();

  useEffect(() => {
    const fetchPendingRequests = async () => {
      setLoading(true);
      setListError("");
      try {
        const [
          exitExamRes,
          extraHoursRes,
          mandatoryRes,
          slotChangeRes,
        ] = await Promise.all([
          studentService.getPendingExitExamRequests(),
          studentService.getPendingExtraHoursRequests(),
          studentService.getPendingMandatoryRemovals(),
          studentService.getPendingSlotChanges(),
        ]);

        const getArray = (res) => {
          if (Array.isArray(res?.data?.data)) return res.data.data;
          if (Array.isArray(res?.data)) return res.data;
          return [];
        };

        const isPendingOrOpen = (status) =>
          ["open", "pending"].includes(String(status || "").toLowerCase());

        const combined = [
          ...getArray(exitExamRes)
            .filter((r) => isPendingOrOpen(r.status))
            .map((r) => ({
              ...r,
              _requestType: "Exit Exam",
            })),
          ...getArray(extraHoursRes)
            .filter((r) => isPendingOrOpen(r.status))
            .map((r) => ({
              ...r,
              _requestType: "Extra Hours",
            })),
          ...getArray(mandatoryRes)
            .filter((r) => isPendingOrOpen(r.status))
            .map((r) => ({
              ...r,
              _requestType: "Mandatory Removal",
            })),
          ...getArray(slotChangeRes)
            .filter((r) => isPendingOrOpen(r.status))
            .map((r) => ({
              ...r,
              _requestType: "Slot Change",
            })),
        ];

        setRequests(combined);
      } catch (err) {
        console.error("Error fetching pending requests:", err);
        setListError(
          err.response?.data?.message || "Failed to load pending requests.",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchPendingRequests();
  }, []);

  const resolveStudentType = (req) => {
    const student = req.student || req.requester;
    const raw = student?.studentType;
    if (!raw) return "UNKNOWN";
    return String(raw).toUpperCase();
  };

  const groups = useMemo(() => {
    if (!requests.length) return {};

    if (groupBy === "all") {
      return { All: requests };
    }

    return requests.reduce((acc, req) => {
      const studentObj = req.student || req.requester;
      let key = "Unknown";

      if (groupBy === "studentType") {
        key = formatStudentType(resolveStudentType(req));
      }
      if (groupBy === "requestType") {
        key = req._requestType;
      }
      if (groupBy === "advisor") {
        key =
          req.advisor?.user?.fullName ||
          studentObj?.advisor?.user?.fullName ||
          "Unassigned";
      }

      if (!acc[key]) acc[key] = [];
      acc[key].push(req);
      return acc;
    }, {});
  }, [requests, groupBy]);

  const handleRowClick = (req) => {
    switch (req._requestType) {
      case "Exit Exam":
        navigate(`/coordinator/requests/exit-exams`);
        break;
      case "Extra Hours":
        navigate(`/coordinator/requests/extra-hours?request=${req._id}`);
        break;
      case "Mandatory Removal":
        navigate(`/coordinator/requests/mandatory-removal`);
        break;
      case "Slot Change":
        navigate(`/coordinator/requests/slot-changes/${req._id}`);
        break;
      default:
        break;
    }
  };

  const formatDate = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const normalizeStatus = (status) => {
    if (!status) return "Pending";
    const s = String(status).toLowerCase();
    if (s === "open" || s === "pending") return "Pending";
    if (s === "approved") return "Approved";
    if (s === "rejected") return "Rejected";
    if (s === "withdrawn") return "Withdrawn";
    if (s === "expired") return "Expired";
    return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  };

  return (
    <div className="pending-work">
      <PageHeading
        eyebrow="Overview"
        title="Pending Work"
      />

      {/* Filter tabs — styled like completed/current/remaining in academic records */}
      <div className="pending-work__filter-bar">
        <div className="pending-work__filter-tabs">
          {GROUP_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`btn-secondary view-section-btn${groupBy === opt.value ? " active" : ""}`}
              onClick={() => setGroupBy(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {listError ? (
        <div className="pending-work__state pending-work__state--error" role="alert">
          {listError}
        </div>
      ) : loading ? (
        <div className="pending-work__state">
          Loading pending requests…
        </div>
      ) : Object.keys(groups).length === 0 ? (
        <div className="pending-work__state">
          No pending requests at the moment. Great job!
        </div>
      ) : (
        <div className="pending-work__groups">
          {Object.entries(groups).map(([groupName, groupRequests]) => (
            <AdminCard key={groupName} className="pending-work__card">
              {/* Card header — same pattern as Decision / History card in slot change details */}
              <header className="pending-work__card-header">
                <div className="pending-work__card-title-row">
                  <h3 className="pending-work__card-title">{groupName}</h3>
                  <span className="pending-work__card-count">
                    {groupRequests.length}
                  </span>
                </div>
              </header>

              {/* Table — styled to match slot-requests table */}
              <div className="pending-work__table-wrap">
                <table className="slot-requests__table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Student ID</th>
                      <th>Request Type</th>
                      <th>Request Details</th>
                      <th>Submitted</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupRequests.map((req) => {
                      const studentObj = req.student || req.requester;
                      let details = "Pending action";
                      if (req._requestType === "Extra Hours")
                        details = `${req.requestedCreditHours || 0} Extra Hours`;
                      if (req._requestType === "Slot Change")
                        details = `${req.courseCode || "Course"} — ${req.componentType || "Component"}`;
                      if (req._requestType === "Mandatory Removal")
                        details = `Remove: ${req.course?.courseCode || "Course"}`;
                      if (req._requestType === "Exit Exam")
                        details = `Exam for: ${req.courseCode || "Course"}`;

                      return (
                        <tr
                          key={req._id}
                          className="slot-requests__row"
                          tabIndex={0}
                          role="link"
                          aria-label={`Open details for ${studentObj?.user?.fullName || "student"} ${req._requestType} request`}
                          onClick={() => handleRowClick(req)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleRowClick(req);
                            }
                          }}
                        >
                          <td data-label="Student">
                            <span className="slot-requests__name">
                              {studentObj?.user?.fullName || "Unknown Student"}
                            </span>
                          </td>
                          <td data-label="Student ID">
                            {studentObj?.studentId || "—"}
                          </td>
                          <td data-label="Request Type">
                            {req._requestType}
                          </td>
                          <td data-label="Request Details">
                            {details}
                          </td>
                          <td data-label="Submitted">
                            {formatDate(req.createdAt)}
                          </td>
                          <td data-label="Status">
                            <SlotChangeStatus status={normalizeStatus(req.status)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </AdminCard>
          ))}
        </div>
      )}
    </div>
  );
}
