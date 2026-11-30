-- Table des articles du blog, stockée dans le schéma applicatif.
CREATE TABLE IF NOT EXISTS signal_moi.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  excerpt TEXT,
  content_html TEXT NOT NULL,
  featured_image VARCHAR(500),
  published BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMP WITH TIME ZONE,
  author_id UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_posts_published_date
  ON signal_moi.posts(published, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author
  ON signal_moi.posts(author_id);
