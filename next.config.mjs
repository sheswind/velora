/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // Maps and aircraft models never change between visits, so phones keep them.
  async headers() {
    return ['/textures/:f*', '/models/:f*'].map(source => ({ source, headers: [{ key: 'cache-control', value: 'public, max-age=604800' }] }));
  },
};
