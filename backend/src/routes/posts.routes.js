const express = require('express');
const router = express.Router();
const { authMiddleware, roleMiddleware } = require('../middlewares/auth');
const { Post } = require('../models');
const db = require('../config/database');

const attachAuthors = async (posts) => {
  const items = (Array.isArray(posts) ? posts : [posts]).filter(Boolean);
  if (!items.length) return Array.isArray(posts) ? [] : null;
  const ids = [...new Set(items.map((post) => post.authorId).filter(Boolean))];
  if (!ids.length) {
    const withoutAuthors = items.map((post) => ({ ...(typeof post.toJSON === 'function' ? post.toJSON() : post), author: null }));
    return Array.isArray(posts) ? withoutAuthors : withoutAuthors[0];
  }
  const placeholders = ids.map((_, index) => `$${index + 1}`).join(', ');
  const result = await db.query(
    `SELECT id, prenom, nom FROM signal_moi.users WHERE id IN (${placeholders})`,
    ids
  );
  const authors = new Map(result.rows.map((author) => [String(author.id), author]));
  const enriched = items.map((post) => ({
    ...post.toJSON(),
    author: authors.get(String(post.authorId)) || null
  }));
  return Array.isArray(posts) ? enriched : enriched[0];
};
const { uploadSingle } = require('../middlewares/upload');
const { Op } = require('sequelize');

// Simple slugify
const slugify = (s) => s.toString().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
  .replace(/[^a-z0-9-]+/g, '-')
  .replace(/--+/g, '-')
  .replace(/^-+|-+$/g, '');

// Administration: liste complète des articles, y compris les brouillons.
router.get('/admin/all', authMiddleware, roleMiddleware('admin'), async (req, res) => {
  try {
    const posts = await Post.findAll({ order: [['updatedAt', 'DESC']] });
    res.json({ success: true, data: await attachAuthors(posts) });
  } catch (err) {
    console.error('Admin posts list error', err);
    res.status(500).json({ error: 'Impossible de charger les articles' });
  }
});

// List posts (public: only published)
router.get('/', async (req, res) => {
  try {
    const posts = await Post.findAll({
      where: { published: true },
      attributes: ['id','title','slug','excerpt','category','featured_image','published_at','authorId'],
      order: [['published_at','DESC']]
    });
    res.json({ success: true, data: await attachAuthors(posts) });
  } catch (err) {
    console.error('Posts list error', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get post by slug
router.get('/:slug', async (req, res) => {
  try {
    const post = await Post.findOne({ where: { slug: req.params.slug } });
    if (!post) return res.status(404).json({ error: 'Post non trouvé' });
    if (!post.published) return res.status(403).json({ error: 'Post non publié' });
    res.json({ success: true, data: await attachAuthors(post) });
  } catch (err) {
    console.error('Get post error', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Create post (admin)
router.post('/', authMiddleware, roleMiddleware('admin'), uploadSingle('featured'), async (req, res) => {
  try {
    const { title, excerpt, content_html, category, published } = req.body;
    if (!String(title || '').trim() || !String(content_html || '').trim()) {
      return res.status(400).json({ error: 'Le titre et le contenu sont obligatoires' });
    }
    const slugBase = slugify(title || 'post');
    let slug = slugBase;
    let i = 1;
    while (await Post.findOne({ where: { slug } })) {
      slug = `${slugBase}-${i++}`;
    }

    const featured_image = req.file ? (req.file.location || (req.file.key ? `/uploads/${req.file.key}` : `/uploads/temp/${req.file.filename}`)) : null;

    const post = await Post.create({
      title,
      slug,
      excerpt,
      category: String(category || 'Actualités').slice(0, 80),
      content_html,
      featured_image,
      published: published === 'true' || published === true,
      published_at: (published === 'true' || published === true) ? new Date() : null,
      authorId: req.user.id
    });

    res.json({ success: true, data: post });
  } catch (err) {
    console.error('Create post error', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Update post (admin)
router.put('/:id', authMiddleware, roleMiddleware('admin'), uploadSingle('featured'), async (req, res) => {
  try {
    const post = await Post.findByPk(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post non trouvé' });

    const { title, excerpt, content_html, category, published } = req.body;
    if (title && title !== post.title) {
      const slugBase = slugify(title);
      let slug = slugBase;
      let i = 1;
      while (await Post.findOne({ where: { slug, id: { [Op.ne]: post.id } } })) {
        slug = `${slugBase}-${i++}`;
      }
      post.slug = slug;
      post.title = title;
    }

    if (excerpt !== undefined) post.excerpt = excerpt;
    if (category !== undefined) post.category = String(category || 'Actualités').slice(0, 80);
    if (content_html !== undefined) post.content_html = content_html;
    if (title !== undefined && !String(title).trim()) return res.status(400).json({ error: 'Le titre est obligatoire' });
    if (req.file) post.featured_image = req.file.location || (req.file.key ? `/uploads/${req.file.key}` : `/uploads/temp/${req.file.filename}`);
    const willPublish = (published === 'true' || published === true);
    if (willPublish && !post.published) {
      post.published = true;
      post.published_at = new Date();
    } else if (!willPublish) {
      post.published = false;
      post.published_at = null;
    }

    await post.save();
    res.json({ success: true, data: post });
  } catch (err) {
    console.error('Update post error', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Delete post (admin)
router.delete('/:id', authMiddleware, roleMiddleware('admin'), async (req, res) => {
  try {
    const post = await Post.findByPk(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post non trouvé' });
    await post.destroy();
    res.json({ success: true });
  } catch (err) {
    console.error('Delete post error', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
