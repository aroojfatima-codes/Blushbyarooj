// Public shop data (products, settings) may be reused for a short while, so repeat
// visits do not wait on the network. Signed-in requests skip it, so an admin who just
// edited something always sees the fresh copy.
const publicCache = (seconds) => (req, res, next) => {
  if (req.method === 'GET' && !req.headers.authorization) {
    res.set('Cache-Control', `public, max-age=${seconds}, stale-while-revalidate=${seconds * 5}`);
  }
  next();
};

module.exports = publicCache;
