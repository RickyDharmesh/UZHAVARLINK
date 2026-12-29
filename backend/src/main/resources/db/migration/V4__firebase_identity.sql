ALTER TABLE users MODIFY email VARCHAR(254) NULL;
ALTER TABLE users MODIFY password_hash VARCHAR(100) NULL;
ALTER TABLE users ADD COLUMN firebase_uid VARCHAR(128) NULL;
CREATE UNIQUE INDEX ux_users_firebase_uid ON users(firebase_uid);
