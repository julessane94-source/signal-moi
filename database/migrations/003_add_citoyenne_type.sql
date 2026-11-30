-- Migration 003: ajouter le type de signalement citoyen (PostgreSQL).
INSERT INTO signal_moi.signalement_types (code, label, description, icon, color, est_actif, order_index)
VALUES
  ('citoyenne', 'Signalement citoyen', 'Signalements d''initiative citoyenne', '🫱', '#2ECC71', true, 13)
ON CONFLICT (code) DO NOTHING;
