const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function PlatformCat({ pose, className = "" }: {
  pose: "perched" | "reclined";
  className?: string;
}) {
  const style = `platform-cat ${className}`;

  if (pose === "reclined") {
    return <img className={style} src={`${basePath}/cat-tabby-reclined.webp`} alt="" width={540} height={373} draggable={false} />;
  }

  return (
    <span className={style} aria-hidden="true">
      <img className="cat-asleep" src={`${basePath}/cat-tabby-asleep.webp`} alt="" width={376} height={424} draggable={false} />
      <span className="cat-expression">
        <img className="cat-alert" src={`${basePath}/cat-tabby-alert.webp`} alt="" width={376} height={424} draggable={false} />
      </span>
    </span>
  );
}
