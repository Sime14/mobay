import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The embedding model's native runtime can't be bundled
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
  // Files read at request time, which the build can't see on its own
  outputFileTracingIncludes: {
    "/api/describe": ["./Data/embeddings/**", "./Data/models/**", "./Data/**/*.csv", "./Data/**/*.json"],
  },
};

export default nextConfig;
