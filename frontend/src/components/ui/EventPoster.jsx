import { useState } from "react";
import { assetUrl } from "../../utils/media";
import DitherThumb from "./DitherThumb";

// Uploaded poster when available, otherwise seeded dither artwork.
export default function EventPoster({ src, seed, alt = "", className = "", size = 72, imgClassName = "" }) {
  const [failed, setFailed] = useState(false);
  const url = assetUrl(src);
  return (
    <div className={`relative overflow-hidden bg-surface-2 ${className}`}>
      {url && !failed ? (
        <img
          src={url}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      ) : (
        <DitherThumb seed={seed || alt} size={size} />
      )}
    </div>
  );
}
