import { sql } from '@/lib/db'

export async function GET(request) {
  try {
    const url = new URL(request.url)
    const authHeader = request.headers.get('authorization')
    const authQuery = url.searchParams.get('Authorization')
    const secret = process.env.ADMIN_SECRET

    if (!secret) {
      return Response.json({ error: 'ADMIN_SECRET not configured' }, { status: 500 })
    }

    const isAuthorized = authHeader === `Bearer ${secret}` || authQuery === `Bearer ${secret}`

    if (!isAuthorized) {
      return Response.json({ error: 'Unauthorized', hint: 'Pass ?Authorization=Bearer <secret>' }, { status: 401 })
    }
    // Members table
    await sql`
      CREATE TABLE IF NOT EXISTS members (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        name VARCHAR(100) NOT NULL,
        name_ko VARCHAR(100),
        graduation_year INTEGER,
        major VARCHAR(200),
        location VARCHAR(200),
        company VARCHAR(200),
        title VARCHAR(200),
        bio TEXT,
        profile_image_url TEXT,
        is_admin BOOLEAN DEFAULT false,
        is_approved BOOLEAN DEFAULT false,
        membership_level VARCHAR(20) DEFAULT 'general',
        email_verified BOOLEAN DEFAULT false,
        verification_token VARCHAR(255),
        verification_token_expires TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW(),
        last_login TIMESTAMP
      )
    `

    // Events table
    await sql`
      CREATE TABLE IF NOT EXISTS events (
        id SERIAL PRIMARY KEY,
        title VARCHAR(300) NOT NULL,
        title_ko VARCHAR(300),
        description TEXT,
        description_ko TEXT,
        event_date TIMESTAMP NOT NULL,
        end_date TIMESTAMP,
        location VARCHAR(300),
        location_ko VARCHAR(300),
        image_url TEXT,
        max_attendees INTEGER,
        created_by INTEGER REFERENCES members(id),
        created_at TIMESTAMP DEFAULT NOW()
      )
    `

    // Event RSVPs table
    await sql`
      CREATE TABLE IF NOT EXISTS event_rsvps (
        id SERIAL PRIMARY KEY,
        event_id INTEGER REFERENCES events(id) ON DELETE CASCADE,
        member_id INTEGER REFERENCES members(id) ON DELETE CASCADE,
        status VARCHAR(20) DEFAULT 'attending',
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(event_id, member_id)
      )
    `

    // News table
    await sql`
      CREATE TABLE IF NOT EXISTS news (
        id SERIAL PRIMARY KEY,
        title VARCHAR(300) NOT NULL,
        title_ko VARCHAR(300),
        content TEXT NOT NULL,
        content_ko TEXT,
        author_id INTEGER REFERENCES members(id),
        image_url TEXT,
        published BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `

    // Organization positions table
    await sql`
      CREATE TABLE IF NOT EXISTS org_positions (
        id SERIAL PRIMARY KEY,
        committee VARCHAR(100) NOT NULL,
        role VARCHAR(50) NOT NULL,
        member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
        sort_order INTEGER DEFAULT 0
      )
    `

    // News comments table
    await sql`
      CREATE TABLE IF NOT EXISTS news_comments (
        id SERIAL PRIMARY KEY,
        news_id INTEGER REFERENCES news(id) ON DELETE CASCADE,
        member_id INTEGER REFERENCES members(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `

    // Site settings table
    await sql`
      CREATE TABLE IF NOT EXISTS site_settings (
        key VARCHAR(100) PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `

    // Past presidents table
    await sql`
      CREATE TABLE IF NOT EXISTS past_presidents (
        id SERIAL PRIMARY KEY,
        member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
        term_start INTEGER NOT NULL,
        term_end INTEGER NOT NULL,
        sort_order INTEGER DEFAULT 0
      )
    `

    // Teams table (admin-editable: orchestra, golf, running crew, etc.)
    // Member assignments live in org_positions with committee = teams.key,
    // role = 'leader' or 'member'.
    await sql`
      CREATE TABLE IF NOT EXISTS teams (
        id SERIAL PRIMARY KEY,
        key VARCHAR(50) UNIQUE NOT NULL,
        name_en VARCHAR(200) NOT NULL,
        name_ko VARCHAR(200),
        description_en TEXT,
        description_ko TEXT,
        leader_label_en VARCHAR(100) NOT NULL DEFAULT 'Leader',
        leader_label_ko VARCHAR(100),
        sort_order INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `

    // Seed initial teams (idempotent — only runs when table is empty)
    const { rows: teamCount } = await sql`SELECT COUNT(*)::int AS n FROM teams`
    if (teamCount[0]?.n === 0) {
      await sql`
        INSERT INTO teams (key, name_en, name_ko, leader_label_en, leader_label_ko, sort_order)
        VALUES
          ('orchestra', 'Longhorn Orchestra', '롱혼 오케스트라', 'Director', '단장', 0),
          ('golf', 'Golf Team', '골프 팀', 'Captain', '주장', 1),
          ('running_crew', 'Running Crew', '러닝 크루', 'Crew Leader', '크루 리더', 2)
      `
    }

    // Seed past presidents (idempotent — only runs when table is empty)
    const { rows: ppCount } = await sql`SELECT COUNT(*)::int AS n FROM past_presidents`
    if (ppCount[0]?.n === 0) {
      await sql`
        INSERT INTO past_presidents (member_id, term_start, term_end, sort_order)
        SELECT id, 2015, 2019, 0 FROM members WHERE id = 135
      `
      await sql`
        INSERT INTO past_presidents (member_id, term_start, term_end, sort_order)
        SELECT id, 2020, 2024, 1 FROM members WHERE id = 36
      `
    }

    // Add columns to members (idempotent)
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT false`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS verification_token VARCHAR(255)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS verification_token_expires TIMESTAMP`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS membership_level VARCHAR(20) DEFAULT 'general'`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS birthday VARCHAR(6)`
    // Visitors (membership_level 'visitor'): their home school and how long they are here.
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS visitor_school VARCHAR(200)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS visit_period VARCHAR(100)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS phone VARCHAR(20)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS linkedin VARCHAR(255)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS instagram VARCHAR(255)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS tiktok VARCHAR(255)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS youtube VARCHAR(255)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS twitter VARCHAR(255)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS interests TEXT`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS password_reset_token VARCHAR(255)`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS password_reset_token_expires TIMESTAMP`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS privacy_consent BOOLEAN DEFAULT false`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS privacy_consent_date TIMESTAMP`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN DEFAULT false`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS marketing_consent_date TIMESTAMP`
    await sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS status VARCHAR(20)`

    // Backfill status from the old approved/pending boolean. Only touches rows
    // that have never been given a status, so it is safe to re-run.
    await sql`
      UPDATE members
      SET status = CASE WHEN is_approved THEN 'active' ELSE 'pending' END
      WHERE status IS NULL
    `
    await sql`ALTER TABLE members ALTER COLUMN status SET DEFAULT 'pending'`

    // Annual dues ledger. One row per payment rather than a flag on the member,
    // so the record of who paid survives the year rolling over. Deliberately has
    // no unique constraint on (member_id, dues_year): instalments and corrections
    // are legitimate, and the admin UI warns about duplicates instead.
    await sql`
      CREATE TABLE IF NOT EXISTS dues_payments (
        id SERIAL PRIMARY KEY,
        member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        dues_year INTEGER NOT NULL,
        amount INTEGER,
        paid_at DATE,
        method VARCHAR(30),
        note TEXT,
        recorded_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `
    await sql`CREATE INDEX IF NOT EXISTS idx_dues_member_year ON dues_payments (member_id, dues_year)`

    // Deposits read from Toss 모임통장 statements (see lib/depositImport). One row
    // per bank transaction, keyed by fingerprint, so re-uploading a statement never
    // records a payment twice. Only 50,000원 deposits in the open dues year are kept.
    await sql`
      CREATE TABLE IF NOT EXISTS bank_deposits (
        id SERIAL PRIMARY KEY,
        fingerprint TEXT UNIQUE NOT NULL,
        occurred_at TIMESTAMPTZ NOT NULL,
        amount INTEGER NOT NULL,
        balance_after BIGINT,
        memo TEXT,
        dues_year INTEGER,
        status VARCHAR(20) NOT NULL,
        reason TEXT,
        suggested_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
        member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
        payment_id INTEGER REFERENCES dues_payments(id) ON DELETE SET NULL,
        no_account BOOLEAN DEFAULT false,
        imported_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
        decided_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `
    await sql`CREATE INDEX IF NOT EXISTS idx_bank_deposits_status ON bank_deposits (status)`

    // Queue for end-of-year dues notices (see lib/duesNotices): one row per member
    // per campaign, so nobody is mailed twice and a capped daily run can resume.
    await sql`
      CREATE TABLE IF NOT EXISTS notice_sends (
        id SERIAL PRIMARY KEY,
        member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        campaign VARCHAR(60) NOT NULL,
        version VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'queued',
        error TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        sent_at TIMESTAMPTZ,
        UNIQUE (member_id, campaign)
      )
    `
    await sql`CREATE INDEX IF NOT EXISTS idx_notice_sends_status ON notice_sends (status, created_at)`

    // Promotions: time-limited campaigns shown as a home-page pop-up and/or the top
    // bar, each with its own page (/promo/<slug>) and optionally an entry form.
    await sql`
      CREATE TABLE IF NOT EXISTS promotions (
        id SERIAL PRIMARY KEY,
        slug VARCHAR(80) UNIQUE NOT NULL,
        title VARCHAR(200) NOT NULL DEFAULT '',
        title_ko VARCHAR(200) NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        body_ko TEXT NOT NULL DEFAULT '',
        image_url TEXT,
        button_label VARCHAR(60) NOT NULL DEFAULT '',
        button_label_ko VARCHAR(60) NOT NULL DEFAULT '',
        button_url TEXT,
        banner_text VARCHAR(200) NOT NULL DEFAULT '',
        banner_text_ko VARCHAR(200) NOT NULL DEFAULT '',
        starts_on DATE NOT NULL,
        ends_on DATE NOT NULL,
        audience VARCHAR(20) NOT NULL DEFAULT 'everyone',
        show_popup BOOLEAN NOT NULL DEFAULT true,
        show_banner BOOLEAN NOT NULL DEFAULT false,
        enabled BOOLEAN NOT NULL DEFAULT true,
        entry_form BOOLEAN NOT NULL DEFAULT false,
        entry_screenshot BOOLEAN NOT NULL DEFAULT false,
        entry_address BOOLEAN NOT NULL DEFAULT false,
        entry_note TEXT NOT NULL DEFAULT '',
        entry_note_ko TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `
    await sql`
      CREATE TABLE IF NOT EXISTS promotion_entries (
        id SERIAL PRIMARY KEY,
        promotion_id INTEGER NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
        member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        screenshot_url TEXT,
        recipient_name VARCHAR(100),
        phone VARCHAR(30),
        address TEXT,
        note TEXT,
        consent_at TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'submitted',
        admin_note TEXT,
        purged_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (promotion_id, member_id)
      )
    `

    // One-time seed. Members marked 'full' before dues were tracked are credited
    // with dues year 2025, the partial year between launch and the first Oct 1
    // collection, so they keep benefits until Jan 1 2027 and then owe 2026 like
    // everyone else. paid_at is left null because only the level was ever stored
    // and the real payment dates are not recoverable.
    //
    // Executives are deliberately not seeded: 'executive' has been doing double
    // duty as role and payment state, so there is no way to tell which of them
    // paid, and inventing rows would put fiction in the ledger. They keep
    // benefits regardless, and their real payments get recorded from this October.
    const { rows: ledger } = await sql`SELECT COUNT(*)::int AS c FROM dues_payments`
    if (ledger[0].c === 0) {
      await sql`
        INSERT INTO dues_payments (member_id, dues_year, amount, paid_at, method, note)
        SELECT id, 2025, 50000, NULL, 'backfill',
               'Backfilled from membership level at launch; original payment date unknown'
        FROM members
        WHERE membership_level = 'full'
      `
    }

    // membership_level now carries only the role, so 'full' is retired once the
    // member's payment is safely in the ledger. Guarded on that row existing
    // rather than run blind: this must never strip benefits from someone who has
    // no payment recorded, and it has to stay safe to re-run.
    //
    // Ordering matters here. Until code that derives benefits from the ledger is
    // deployed, the running app still reads membership_level = 'full' directly,
    // so this step has to land with or after that deploy, never before it.
    await sql`
      UPDATE members SET membership_level = 'general'
      WHERE membership_level = 'full'
        AND EXISTS (SELECT 1 FROM dues_payments d WHERE d.member_id = members.id)
    `

    // There used to be a blanket "UPDATE members SET email_verified = true WHERE
    // is_approved = true" here, a one-off for accounts created before email
    // verification existed. Because signup also set is_approved = true, every run
    // of this route then verified every signup that had never clicked its link —
    // including addresses that cannot receive mail (naver.con, uexas.edu). The
    // only way to become verified is now the link itself.

    // Add columns to events (idempotent)
    await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS external_url TEXT`
    await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS image_url TEXT`
    await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS time_tba BOOLEAN DEFAULT false`
    await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS location_tba BOOLEAN DEFAULT false`
    await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS attendee_override INTEGER`
    // Guests a member may bring along on one RSVP (0 = members only), and the
    // guests each RSVP brings. Headcount is attending RSVPs plus their guests.
    await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS max_guests INTEGER NOT NULL DEFAULT 5`
    await sql`ALTER TABLE event_rsvps ADD COLUMN IF NOT EXISTS guest_count INTEGER NOT NULL DEFAULT 0`
    await sql`ALTER TABLE event_rsvps ADD COLUMN IF NOT EXISTS guest_names VARCHAR(300)`
    // Convert event_date/end_date to TEXT so the exact entered value is preserved (no timezone shifting)
    // Only convert if columns are still timestamp type (idempotent)
    await sql`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'events' AND column_name = 'event_date'
            AND data_type != 'text'
        ) THEN
          ALTER TABLE events ALTER COLUMN event_date TYPE TEXT
            USING to_char(event_date AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI');
        END IF;
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'events' AND column_name = 'end_date'
            AND data_type != 'text'
        ) THEN
          ALTER TABLE events ALTER COLUMN end_date TYPE TEXT
            USING to_char(end_date AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI');
        END IF;
      END $$
    `

    // Add columns to news (idempotent)
    await sql`ALTER TABLE news ADD COLUMN IF NOT EXISTS category VARCHAR(20) DEFAULT 'news'`
    await sql`ALTER TABLE news ADD COLUMN IF NOT EXISTS subcategory VARCHAR(30)`
    await sql`ALTER TABLE news ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'approved'`
    await sql`ALTER TABLE news ADD COLUMN IF NOT EXISTS external_url TEXT`
    await sql`ALTER TABLE news ADD COLUMN IF NOT EXISTS external_url_ko TEXT`
    await sql`ALTER TABLE news ADD COLUMN IF NOT EXISTS view_count INTEGER DEFAULT 0`
    // Where a news thumbnail came from before it was resized into Blob storage, so
    // the conversion is reversible and a re-sync can tell what each copy is of.
    await sql`ALTER TABLE news ADD COLUMN IF NOT EXISTS image_original_url TEXT`

    // Migrate old 'news' category to 'sxsk'
    await sql`UPDATE news SET category = 'sxsk' WHERE category = 'news'`

    return Response.json({ success: true, message: 'All tables created successfully' })
  } catch (error) {
    console.error('DB init error:', error)
    return Response.json({ error: error.message, stack: error.stack }, { status: 500 })
  }
}
