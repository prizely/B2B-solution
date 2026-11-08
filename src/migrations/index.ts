import * as migration_20261107_170437_initial from './20261107_170437_initial';

export const migrations = [
  {
    up: migration_20261107_170437_initial.up,
    down: migration_20261107_170437_initial.down,
    name: '20261107_170437_initial'
  },
];
