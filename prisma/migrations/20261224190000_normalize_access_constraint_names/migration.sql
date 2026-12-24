DO $$
DECLARE
    name_pair RECORD;
BEGIN
    IF to_regclass('public.access') IS NOT NULL THEN
        FOR name_pair IN
            SELECT * FROM (VALUES
                ('portfolio_access_pkey', 'access_pkey'),
                ('portfolio_access_asset_id_fkey', 'access_asset_id_fkey'),
                ('portfolio_access_member_id_fkey', 'access_member_id_fkey'),
                ('portfolio_access_portfolio_id_fkey', 'access_portfolio_id_fkey'),
                ('portfolio_access_role_id_fkey', 'access_role_id_fkey')
            ) AS names(old_name, new_name)
        LOOP
            IF EXISTS (
                SELECT 1 FROM pg_constraint
                WHERE conrelid = 'public.access'::regclass AND conname = name_pair.old_name
            ) AND NOT EXISTS (
                SELECT 1 FROM pg_constraint
                WHERE conrelid = 'public.access'::regclass AND conname = name_pair.new_name
            ) THEN
                EXECUTE format('ALTER TABLE public.access RENAME CONSTRAINT %I TO %I', name_pair.old_name, name_pair.new_name);
            END IF;
        END LOOP;

        FOR name_pair IN
            SELECT * FROM (VALUES
                ('portfolio_access_pkey', 'access_pkey'),
                ('portfolio_access_asset_id_idx', 'access_asset_id_idx'),
                ('portfolio_access_member_id_idx', 'access_member_id_idx'),
                ('portfolio_access_portfolio_id_idx', 'access_portfolio_id_idx'),
                ('portfolio_access_role_id_idx', 'access_role_id_idx'),
                ('portfolio_access_status_idx', 'access_status_idx')
            ) AS names(old_name, new_name)
        LOOP
            IF to_regclass(format('public.%I', name_pair.old_name)) IS NOT NULL
               AND to_regclass(format('public.%I', name_pair.new_name)) IS NULL THEN
                EXECUTE format('ALTER INDEX public.%I RENAME TO %I', name_pair.old_name, name_pair.new_name);
            END IF;
        END LOOP;
    END IF;
END $$;
