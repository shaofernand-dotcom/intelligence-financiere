/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    // jspdf référence optionnellement canvg/html2canvas/dompurify (export HTML->PDF, non utilisé ici).
    // On indique à webpack de ne pas tenter de les résoudre plutôt que de les installer inutilement.
    config.resolve.fallback = {
      ...config.resolve.fallback,
      canvg: false,
      html2canvas: false,
      dompurify: false,
    };
    return config;
  },
};

module.exports = nextConfig;
