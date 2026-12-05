
    import React, { useEffect, useState } from 'react';
    import api from '../../services/api';
    import './studentSummerRegistration.css';

    export default function StudentSummerRegistration() {
      const [offerings, setOfferings] = useState([]);
      const [pendingRegistrations, setPendingRegistrations] = useState([]);
      const [myRegistrations, setMyRegistrations] = useState([]);
      const [selected, setSelected] = useState(null);
      const [error, setError] = useState('');
      const [success, setSuccess] = useState('');
      const [loading, setLoading] = useState(true);
      const [registeringId, setRegisteringId] = useState(null);
      const [paying, setPaying] = useState(false);

      const loadOfferings = async () => {
        setLoading(true);
        setError('');

        try {
          const response = await api.get('/summer/offerings/published');
          const data = response.data?.data ?? response.data;

          setOfferings(
            Array.isArray(data) ? data : data?.offerings || []
          );
        } catch (err) {
          setError(
            err.response?.data?.message ||
            `Could not load summer offerings (${err.response?.status || 'Network Error'}).`
          );
        } finally {
          setLoading(false);
        }
      };

       const loadPendingRegistrations = async () => {
    try {
      const response = await api.get('/summer/my-pending-registrations');
      const data = response.data?.data ?? response.data;

      setPendingRegistrations(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(
        'Could not load pending summer registrations:',
        err.response?.data || err.message
      );
    }
  };

  const loadMyRegistrations = async () => {
    try {
      const response = await api.get('/summer/my-registrations');
      const data = response.data?.data ?? response.data;
      setMyRegistrations(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(
        'Could not load my summer registrations:',
        err.response?.data || err.message
      );
    }
  };

       useEffect(() => {
    loadOfferings();
    loadPendingRegistrations();
    loadMyRegistrations();
  }, []);

      const handleRegister = async (offering) => {
        setError('');
        setSuccess('');
        setRegisteringId(offering._id);

        try {
          const response = await api.post('/summer/register', {
            offeringId: offering._id,
          });

          const registration = response.data?.data ?? response.data;

          setSelected(registration);
          await loadPendingRegistrations();
        } catch (err) {
          setError(
            err.response?.data?.message || 'Registration failed.'
          );
        } finally {
          setRegisteringId(null);
        }
      };

      const handlePay = async () => {
        if (!selected?._id) return;

        setPaying(true);
        setError('');
        setSuccess('');

        try {
          await api.post('/summer/pay', {
            registrationId: selected._id,
            method: 'wallet',
          });

          setSelected(null);
          setSuccess('Your summer course registration has been paid successfully.');

               await loadOfferings();
      await loadPendingRegistrations();
      await loadMyRegistrations();
        } catch (err) {
          setError(
            err.response?.data?.message || 'Payment failed.'
          );

          setTimeout(() => {
            setError('');
          }, 5000);

          await loadPendingRegistrations();
        } finally {
          setPaying(false);
        }
      };

        const selectedCourse = selected?.courseOffering?.course;
  const selectedPrice = selected?.courseOffering?.price ?? 0;

  const enrolledOfferingIds = new Set(
    myRegistrations
      .filter(r => r.status === 'Paid')
      .map(r => String(r.courseOffering?._id || r.courseOffering))
  );

      const closePayment = () => {
        if (!paying) setSelected(null);
      };

      return (
        <div className="student-summer student-summer--registration">
          <div className="student-summer__card">

            <div className="student-summer__header">
              <div>
                <p>Choose an available course and complete your registration.</p>
              </div>
            </div>

            {pendingRegistrations.length > 0 && (
              <div className="student-summer__pending-section">
                <div className="student-summer__pending-heading">
                  <div>
                    <h2>Awaiting Payment</h2>
                    <p>Your reserved Summer courses are waiting for payment.</p>
                  </div>

                  <span>{pendingRegistrations.length} pending</span>
                </div>

                <div className="student-summer__pending-list">
                  {pendingRegistrations.map((registration) => {
                    const course = registration.courseOffering?.course;
                    const deadline = new Date(registration.paymentDeadline);

                    return (
                      <div
                        className="student-summer__pending-item"
                        key={registration._id}
                      >
                        <div className="student-summer__pending-course">
                          <strong>{course?.courseCode || 'SUMMER COURSE'}</strong>
                          <span>{course?.courseName || 'Course details unavailable'}</span>
                          <small>
                            {course?.creditHours ?? '—'} credit hours
                          </small>
                        </div>

                        <div className="student-summer__pending-amount">
                          <strong>
                            {Number(registration.courseOffering?.price ?? 0).toLocaleString()} EGP
                          </strong>
                          <span>
                            Expires at {deadline.toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="student-summer__pay-now"
                          onClick={() => setSelected(registration)}
                        >
                          <i className="fas fa-wallet"></i>
                          Pay Now
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {error && (
              <div className="student-summer__message error" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="student-summer__message success" role="status">
                {success}
              </div>
            )}

            {loading ? (
              <div className="student-summer__state">
                Loading available courses...
              </div>
            ) : offerings.length === 0 ? (
              <div className="student-summer__empty">
                <strong>No courses available</strong>
                <p>There are currently no summer courses open for registration.</p>
              </div>
            ) : (
              <div className="student-summer__table-wrap">
                <table className="student-summer__table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Credits</th>
                      <th>Tuition</th>
                      <th>Seats</th>
                      <th>Minimum</th>
                      <th>Slots</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>

                  <tbody>
                    {offerings.map((offering) => {
                      const course = offering.course;
                      const slots = offering.slots || [];

                      const availableSeats = slots.reduce(
                        (total, slot) =>
                          total +
                          Math.max(
                            0,
                            (slot.maxCapacity || 0) - (slot.assignedCount || 0)
                          ),
                        0
                      );

                                      const unavailable =
                    availableSeats <= 0 || slots.length === 0;
                  const alreadyEnrolled = enrolledOfferingIds.has(String(offering._id));

                  return (
                    <tr key={offering._id}>
                          <td className="student-summer__course">
                            <strong>
                              {course?.courseCode || 'SUMMER COURSE'}
                            </strong>
                            <span>
                              {course?.courseName || 'Course details unavailable'}
                            </span>
                          </td>

                          <td>{course?.creditHours ?? '—'}</td>

                          <td className="student-summer__price">
                            {(offering.price ?? 0).toLocaleString()} EGP
                          </td>

                          <td>{availableSeats}</td>

                          <td>{offering.minEnrollment ?? '—'}</td>

                          <td>{slots.length}</td>

                          <td>
                                                    <span
                          className={`student-summer__status ${
                            alreadyEnrolled ? 'available' : (unavailable ? 'unavailable' : 'available')
                          }`}
                        >
                          {alreadyEnrolled ? 'Enrolled' : (unavailable ? 'Full' : 'Open')}
                        </span>
                          </td>

                          <td className="student-summer__action-cell">
                                                     <button
                            type="button"
                            className="student-summer__register"
                            onClick={() => handleRegister(offering)}
                            disabled={
                              registeringId === offering._id ||
                              registeringId !== null ||
                              unavailable ||
                              alreadyEnrolled
                            }
                          >
                            {alreadyEnrolled
                              ? 'Registered'
                              : registeringId === offering._id
                                ? 'Registering...'
                                : unavailable
                                  ? 'Unavailable'
                                  : 'Register'}
                          </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selected && (
            <div
              className="student-summer__overlay"
              onClick={closePayment}
            >
              <div
                className="student-summer__modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="summer-payment-title"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="student-summer__modal-header">
                  <div>
                    <h2 id="summer-payment-title">Complete payment</h2>
                    <p>Your place is temporarily reserved.</p>
                  </div>

                  <button
                    type="button"
                    className="student-summer__close"
                    onClick={closePayment}
                    disabled={paying}
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>

                <div className="student-summer__payment-course">
                  <span>{selectedCourse?.courseCode || 'SUMMER COURSE'}</span>
                  <strong>
                    {selectedCourse?.courseName || 'Course details'}
                  </strong>
                  <small>
                    {selectedCourse?.creditHours ?? '—'} credit hours
                  </small>
                </div>

                <div className="student-summer__payment-total">
                  <span>Amount due</span>
                  <strong>
                    {Number(selectedPrice).toLocaleString()} EGP
                  </strong>
                </div>

                <div className="student-summer__payment-label">
                  Payment method
                </div>

                <div className="student-summer__payment-select">
                  Pay using Wallet
                </div>

                <p className="student-summer__payment-note">
                  Complete payment before the temporary reservation expires.
                </p>

                <div className="student-summer__modal-actions">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={closePayment}
                    disabled={paying}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={handlePay}
                    disabled={paying}
                  >
                    {paying ? 'Processing...' : 'Confirm payment'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }
