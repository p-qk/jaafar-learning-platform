export default function PlatformCat({ className = "" }: { className?: string }) {
  return (
    <span className={`platform-cat ${className}`} aria-hidden="true">
      <span className="cat-tail" />
      <span className="cat-coat" />
      <span className="cat-head">
        <span className="cat-ear cat-ear-left" />
        <span className="cat-ear cat-ear-right" />
        <span className="cat-face">
          <span className="cat-stripes" />
          <span className="cat-eye cat-eye-left" />
          <span className="cat-eye cat-eye-right" />
          <span className="cat-muzzle" />
          <span className="cat-whiskers cat-whiskers-left" />
          <span className="cat-whiskers cat-whiskers-right" />
        </span>
      </span>
      <span className="cat-paw cat-paw-left" />
      <span className="cat-paw cat-paw-right" />
    </span>
  );
}
