// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_certain_yellow_claw.sql';
import m0001 from './0001_yummy_the_enforcers.sql';
import m0002 from './0002_photo_location.sql';
import m0003 from './0003_workout_plan_cache.sql';
import m0004 from './0004_dono_series_e_dieta.sql';
import m0005 from './0005_relatorios_do_ciclo.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005
    }
  }
  