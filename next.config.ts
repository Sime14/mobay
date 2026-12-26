import type { NextConfig } from "next";

// Files read at request time, which the build can't see on its own. Only the merged
// CSVs are used; the two they were made from would double the size of the server.
const CATALOG = ["./Data/*/merged_movies_data_*.csv", "./Data/tmdb/*.json", "./Data/anilist/*.json"];
const VECTORS = "./Data/embeddings/**";

const nextConfig: NextConfig = {
  // The embedding model's native runtime can't be bundled
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
  outputFileTracingIncludes: {
    "/api/recommend": CATALOG,
    "/title/[[]id[]]": [...CATALOG, VECTORS],
    "/api/describe": [
      ...CATALOG,
      VECTORS,
      "./Data/models/**",
      // transformers loads its runtime in a way the build doesn't follow. Without these
      // the live site can't load the model and falls back to matching words.
      "./node_modules/onnxruntime-node/package.json",
      "./node_modules/onnxruntime-node/dist/**",
      // By name: installing on Linux also downloads ~300 MB of graphics-card libraries here
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime.so.1",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/onnxruntime_binding.node",
      "./node_modules/onnxruntime-common/**",
    ],
  },
  outputFileTracingExcludes: {
    "/*": [
      "./Data/*/advanced_*.csv",
      "./Data/*/imdb_*.csv",
      "./.git/**",
      "./node_modules/onnxruntime-node/bin/napi-v6/{darwin,win32}/**",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/arm64/**",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/*providers*",
      "./node_modules/onnxruntime-web/**",
      "./node_modules/typescript/**",
    ],
    "/api/recommend": ["./Data/embeddings/**", "./Data/models/**"],
    "/title/[[]id[]]": ["./Data/models/**", "./node_modules/@img/**", "./node_modules/onnxruntime-node/**"],
  },
};

export default nextConfig;
