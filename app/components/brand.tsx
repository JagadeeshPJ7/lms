export const platformName = "INAVAP";

export function Brand() {
  return <>{platformName.slice(0, 3)}<span>{platformName.slice(3)}</span></>;
}
