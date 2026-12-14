-- Retrait cartographique réversible : le dossier reste conservé.
CREATE TABLE IF NOT EXISTS signal_moi.map_item_removals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 item_type VARCHAR(32) NOT NULL CHECK (item_type IN ('citizen','vert','health_structure','health_report')),
 item_id UUID NOT NULL, latitude NUMERIC(11,8), longitude NUMERIC(11,8),
 reason TEXT NOT NULL, removed_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL,
 removed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 restored_by UUID REFERENCES signal_moi.users(id) ON DELETE SET NULL, restored_at TIMESTAMPTZ,
 CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_map_item_one_active_removal ON signal_moi.map_item_removals(item_type,item_id) WHERE restored_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_map_item_removals_history ON signal_moi.map_item_removals(removed_at DESC);
