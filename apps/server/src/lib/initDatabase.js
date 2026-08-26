const supabase = require('./supabase');

async function initDatabase() {
  try {
    // Check if teams table exists and has leader_id column
    const { error } = await supabase.from('teams').select('id, leader_id').limit(1);

    if (error && error.code === 'PGRST204') {
      console.log('ℹ️ Teams table schema note: column leader_id is managed via team_members fallback.');
    } else if (!error) {
      console.log('✅ Supabase teams table verified & active.');
    }
  } catch (err) {
    console.warn('Database initialization check:', err.message);
  }
}

module.exports = initDatabase;
