-- AI AGENT OFFICE — seed Fase 1: 9 departemen, satu agen & karakter per departemen.
-- Data referensi saja. Tidak ada tugas, keluaran, atau log AI buatan.
-- Provider/model agen sengaja NULL sampai Owner mengonfigurasinya di Pengaturan (Fase 3).
begin;

insert into departments (slug, division_no, name, kind, description, requires_approval, color) values
 ('research_seo',    1, 'Research & SEO',  'production',   'Riset topik, keyword, kompetitor, tren, dan strategi SEO.',               true,  '#2F80ED'),
 ('writers_room',    2, 'Writers'' Room',  'production',   'Naskah video, hook, storytelling, caption, dan call to action.',           true,  '#9B51E0'),
 ('voice_studio',    3, 'Voice Studio',    'production',   'Voiceover AI, text-to-speech, pemilihan suara, dan pemrosesan audio.',      true,  '#EB5757'),
 ('motion_editing',  4, 'Motion Editing',  'production',   'Editing video, motion graphics, transisi, subtitle, dan rendering.',        true,  '#F2994A'),
 ('quality_control', 5, 'Quality Control', 'production',   'Validasi naskah, audio, video, konsistensi brand, dan laporan revisi.',     true,  '#27AE60'),
 ('director_office', 6, 'Director Office', 'orchestrator', 'Orkestrator pusat: menganalisis tugas, membuat rencana, dan mengatur serah terima.', false, '#1F3A5F'),
 ('game_room',       7, 'Game Room',       'recreation',   'Ruang rekreasi virtual. Bukan departemen produksi; aktivitas adalah simulasi visual.', false, '#00A3A3'),
 ('pantry',          8, 'Pantry',          'recreation',   'Ruang istirahat kopi virtual. Aktivitas adalah simulasi visual.',            false, '#A0522D'),
 ('inbox',           9, 'Inbox',           'support',      'Penerimaan tugas, pesan antar-departemen, notifikasi, dan riwayat.',         false, '#6C7A89');

insert into agents (department_id, name, role_title)
select d.id, v.name, v.role_title from (values
 ('research_seo',    'Rio',   'Peneliti SEO & Strategi'),
 ('writers_room',    'Wulan', 'Penulis Naskah'),
 ('voice_studio',    'Vero',  'Produser Suara'),
 ('motion_editing',  'Moka',  'Editor Motion'),
 ('quality_control', 'Qori',  'Pemeriksa Kualitas'),
 ('director_office', 'Dara',  'Direktur Konten'),
 ('game_room',       'Gema',  'Penghuni Ruang Game'),
 ('pantry',          'Kopi',  'Penjaga Pantry'),
 ('inbox',           'Indra', 'Resepsionis Inbox')
) as v(slug, name, role_title) join departments d on d.slug = v.slug;

-- Semua karakter mulai IDLE. Keadaan berubah hanya lewat activity_events yang tercatat.
insert into office_characters (department_id, agent_id, name, appearance, is_simulated)
select a.department_id, a.id, a.name,
       jsonb_build_object('color', d.color),
       d.kind = 'recreation'
from agents a join departments d on d.id = a.department_id;

insert into system_settings (key, value) values
 ('app.phase', '2'::jsonb),
 ('approvals.require_for_production', 'true'::jsonb),
 ('publishing.auto_publish', 'false'::jsonb);

commit;
