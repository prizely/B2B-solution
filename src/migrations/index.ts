import * as migration_20261107_170437_initial from './20261107_170437_initial';
import * as migration_20261112_173456_dashboard_fixes from './20261112_173456_dashboard_fixes';

export const migrations = [
  {
    up: migration_20261107_170437_initial.up,
    down: migration_20261107_170437_initial.down,
    name: '20261107_170437_initial',
  },
  {
    up: migration_20261112_173456_dashboard_fixes.up,
    down: migration_20261112_173456_dashboard_fixes.down,
    name: '20261112_173456_dashboard_fixes'
  },
];
