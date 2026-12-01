const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const pullCatSource = `${basePath}/cat-tabby-pulling.webp`;

export default function PlatformCat({ pose, className = "" }: {
  pose: "perched" | "reclined" | "pulling";
  className?: string;
}) {
  const style = `platform-cat ${className}`;

  if (pose === "pulling") {
    return <img className={style} src={pullCatSource} alt="" width={580} height={348} draggable={false} />;
  }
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
