import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../services/api";

export default function CoordinatorFeedbacks() {
  const { id } = useParams();

  const [loading, setLoading] =
    useState(true);

  const [data, setData] =
    useState({
      feedbacks: [],
      averageRating: 0,
      total: 0,
    });

  useEffect(() => {
    load();
  }, []);

  const load =
    async () => {
      try {
        const res =
          await api.get(
            `/registrations/feedbacks/${id}`
          );

        console.log(
          "FEEDBACK RESPONSE:",
          res.data
        );

        setData(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-fg">
        Loading feedbacks...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg p-6 text-fg">
      <h1 className="page-title mb-6">
        Event Feedbacks
      </h1>

      {/* Stats */}
      <div className="mb-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-5">
          <h3 className="text-muted">
            Average Rating
          </h3>

          <p className="mt-2 text-3xl font-bold">
            ⭐
            {
              data.averageRating
            }
            /5
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <h3 className="text-muted">
            Total Feedbacks
          </h3>

          <p className="mt-2 text-3xl font-bold">
            {data.total}
          </p>
        </div>
      </div>

      {/* Feedback Cards */}
      <div className="space-y-4">
        {data.feedbacks
          ?.length ===
        0 ? (
          <div className="rounded-xl border border-line bg-surface p-5 text-muted">
            No feedbacks yet
          </div>
        ) : (
          data.feedbacks?.map(
            (f) => (
              <div
                key={f._id}
                className="rounded-xl border border-line bg-surface p-5"
              >
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg">
                      {
                        f
                          .participant
                          ?.name
                      }
                    </h3>

                    <p className="text-sm text-muted">
                      {
                        f
                          .participant
                          ?.email
                      }
                    </p>
                  </div>

                  <div className="text-2xl font-bold">
                    ⭐
                    {f.rating}
                  </div>
                </div>

                {/* COMMENT */}
                <div className="mt-4 rounded-lg bg-surface-2 p-4">
                  <p className="text-xs uppercase text-muted">
                    Feedback
                  </p>

                  <p className="mt-2 text-fg-2">
                    {f.comment ||
                      "No comment"}
                  </p>
                </div>

                {/* LIKED MOST */}
                <div className="mt-3 rounded-lg bg-surface-2 p-4">
                  <p className="text-xs uppercase text-muted">
                    What they liked
                  </p>

                  <p className="mt-2 text-fg-2">
                    {f.likedMost ||
                      "No response"}
                  </p>
                </div>

                {/* SUGGESTIONS */}
                <div className="mt-3 rounded-lg bg-surface-2 p-4">
                  <p className="text-xs uppercase text-muted">
                    Suggestions
                  </p>

                  <p className="mt-2 text-fg-2">
                    {f.suggestions ||
                      "No suggestions"}
                  </p>
                </div>
              </div>
            )
          )
        )}
      </div>
    </div>
  );
}