-- Ajoute une catégorie éditoriale aux articles du blog.
ALTER TABLE signal_moi.posts
  ADD COLUMN IF NOT EXISTS category VARCHAR(80) NOT NULL DEFAULT 'Actualités';
