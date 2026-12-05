
import {
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import toast from "react-hot-toast";

import {
  api,
} from "../services/api";

export default function HodFeedbacks() {
  const navigate =
    useNavigate();

  const [loading, setLoading] =
    useState(true);

  const [feedbackEvents,
    setFeedbackEvents] =
    useState([]);


  const load =
    async () => {
      try {

        const res =
          await api.get(
            "/events/public"
          );

        const events =
          res.data.events ||
          [];

        const feedbackSummary =
          [];

        for (const event of events) {
          const subevents =
            event.subevents ||
            [];

          for (const sub of subevents) {
            try {
              const fbRes =
                await api.get(
                  `/registrations/feedbacks/${sub._id}`
                );

              feedbackSummary.push({
                eventName:
                  event.name,

                subeventName:
                  sub.name,

                subeventId:
                  sub._id,

                averageRating:
                  fbRes.data
                    ?.averageRating ||
                  0,

                total:
                  fbRes.data
                    ?.total ||
                  0,
              });
            } catch {
              feedbackSummary.push({
                eventName:
                  event.name,

                subeventName:
                  sub.name,

                subeventId:
                  sub._id,

                averageRating: 0,
                total: 0,
              });
            }
          }
        }

        setFeedbackEvents(
          feedbackSummary
        );
      } catch (err) {
        console.error(err);

        toast.error(
          "Failed to load feedbacks"
        );
      } finally {
        setLoading(false);
      }
    };


  useEffect(() => {
    // deferred so the loader's state updates happen outside the effect body
    Promise.resolve().then(load);
  }, []);  

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-fg">
        Loading feedbacks...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg p-6 text-fg">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="page-title">
            Event Feedbacks
          </h1>

          <p className="mt-1 text-muted">
            View all feedbacks event-wise
          </p>
        </div>

        <button
          onClick={load}
          className="btn btn-ghost"
        >
          Refresh
        </button>
      </div>

      {feedbackEvents.length ===
      0 ? (
        <div className="rounded-xl border border-line bg-surface p-6 text-muted">
          No feedbacks available
        </div>
      ) : (
        <div className="space-y-4">
          {feedbackEvents.map(
            (
              item,
              index
            ) => (
              <div
                key={index}
                className="rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-xl">
                      {
                        item.eventName
                      }
                    </h2>

                    <p className="text-muted">
                      {
                        item.subeventName
                      }
                    </p>
                  </div>

                  <div className="flex items-center gap-8">
                    <div>
                      <p className="text-sm text-muted">
                        Avg Rating
                      </p>

                      <p className="text-2xl font-bold">
                        ⭐
                        {
                          item.averageRating
                        }
                        /5
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-muted">
                        Feedbacks
                      </p>

                      <p className="text-2xl font-bold">
                        {
                          item.total
                        }
                      </p>
                    </div>

                    <button
                      onClick={() =>
                        navigate(
                          `/coordinator/feedbacks/${item.subeventId}`
                        )
                      }
                      className="btn btn-primary"
                    >
                      View Feedback
                    </button>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

