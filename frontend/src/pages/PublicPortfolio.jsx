import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../services/api";
import PortfolioView from "../components/PortfolioView";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonList } from "../components/ui/Skeleton";

// Public, shareable student portfolio: /p/:slug
export default function PublicPortfolio() {
  const { slug } = useParams();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let alive = true;
    api.get(`/portfolio/${encodeURIComponent(slug)}`).then(
      ({ data }) => alive && setState({ loading: false, portfolio: data.portfolio }),
      () => alive && setState({ loading: false, missing: true })
    );
    return () => {
      alive = false;
    };
  }, [slug]);

  if (state.loading) return <SkeletonList rows={4} />;
  if (state.missing) return <EmptyState title="Portfolio not found" description="This portfolio does not exist or is no longer public." />;
  return <PortfolioView p={state.portfolio} />;
}
