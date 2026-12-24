import type { MetadataRoute } from "next";
import { platformName } from "./components/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: platformName,
    short_name: platformName,
    start_url: "/",
    icons: [
      { src: "/apple-icon.png", sizes: "1024x1024", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
