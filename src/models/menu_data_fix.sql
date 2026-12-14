-- Data-only fix so the dynamic sidebar menu (GET /menu/:type) reproduces the layout that used to be
-- hardcoded. No schema change. Matched by name + type (never by id); safe to run more than once.
-- Run it once per database, e.g.:  mysql <db> < src/models/menu_data_fix.sql

-- Group headings: "... MASTER"
UPDATE `PageGroup` SET `name` = 'LOCATION & GEOGRAPHY MASTER' WHERE `type` = 'Masters' AND `name` = 'LOCATION & GEOGRAPHY';
UPDATE `PageGroup` SET `name` = 'BUSINESS & PARTIES MASTER'   WHERE `type` = 'Masters' AND `name` = 'BUSINESS & PARTIES';
UPDATE `PageGroup` SET `name` = 'PEOPLE MANAGEMENT MASTER'    WHERE `type` = 'Masters' AND `name` = 'PEOPLE MANAGEMENT';
UPDATE `PageGroup` SET `name` = 'MANAGEMENT MASTER'           WHERE `type` = 'Masters' AND `name` = 'MANAGEMENT';

-- The PROCESS transactions group was flagged inactive (the old sidebar ignored the flag)
UPDATE `PageGroup` SET `active` = true WHERE `type` = 'Transactions' AND `name` = 'PROCESS';

-- OPERATION MASTER belongs to Management (it sat in COMMON)
UPDATE `Page` p
JOIN `PageGroup` g ON g.`type` = 'Masters' AND g.`name` = 'MANAGEMENT MASTER'
SET p.`pageGroupId` = g.`id`
WHERE p.`type` = 'Masters' AND p.`name` = 'OPERATION MASTER';
