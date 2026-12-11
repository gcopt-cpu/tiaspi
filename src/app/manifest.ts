import { at } from "@/lib/base";
import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tiaspi",
    short_name: "Tiaspi",
    description: "Learn to read Bohairic Coptic as it is prayed in the Coptic Orthodox Church.",
    start_url: at("/"),
    display: "standalone",
    background_color: "#f6f1e7",
    theme_color: "#f6f1e7",
    icons: [
      { src: at("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: at("/icon-512.png"), sizes: "512x512", type: "image/png" },
    ],
  };
}
