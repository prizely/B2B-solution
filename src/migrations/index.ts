import * as migration_20261107_170437_initial from './20261107_170437_initial';
import * as migration_20261112_173456_dashboard_fixes from './20261112_173456_dashboard_fixes';
import * as migration_20261119_025946_website_events from './20261119_025946_website_events';
import * as migration_20261119_172755_opportunities from './20261119_172755_opportunities';

export const migrations = [
  {
    up: migration_20261107_170437_initial.up,
    down: migration_20261107_170437_initial.down,
    name: '20261107_170437_initial',
  },
  {
    up: migration_20261112_173456_dashboard_fixes.up,
    down: migration_20261112_173456_dashboard_fixes.down,
    name: '20261112_173456_dashboard_fixes',
  },
  {
    up: migration_20261119_025946_website_events.up,
    down: migration_20261119_025946_website_events.down,
    name: '20261119_025946_website_events',
  },
  {
    up: migration_20261119_172755_opportunities.up,
    down: migration_20261119_172755_opportunities.down,
    name: '20261119_172755_opportunities'
  },
];
