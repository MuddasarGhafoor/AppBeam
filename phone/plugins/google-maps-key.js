// Maps need a Google key inside the app. It comes from the GitHub secret GOOGLE_MAPS_API_KEY,
// so it is never written in this repository. Google's map closes the app when there is no key
// at all. With the text below in its place, the map only stays empty.
module.exports = (config) => {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY || 'no-key';
  config.android = { ...config.android, config: { ...config.android?.config, googleMaps: { apiKey } } };
  return config;
};
