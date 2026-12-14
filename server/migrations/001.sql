CREATE TABLE IF NOT EXISTS roles (name TEXT PRIMARY KEY);
INSERT INTO roles VALUES ('CUSTOMER'),('OWNER'),('MANAGER'),('SUPPORT'),('ADMIN') ON CONFLICT DO NOTHING;
CREATE TABLE users (
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL,
 role TEXT NOT NULL REFERENCES roles, owner_id TEXT REFERENCES users,
 verified INTEGER NOT NULL DEFAULT 0, disabled INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL
);
CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users, expires TEXT NOT NULL);
CREATE TABLE tokens (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users, purpose TEXT NOT NULL, expires TEXT NOT NULL);
CREATE TABLE properties (
 id TEXT PRIMARY KEY, owner_id TEXT REFERENCES users, name TEXT NOT NULL, city TEXT NOT NULL,
 kind TEXT NOT NULL, description TEXT NOT NULL, address TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
 accessible INTEGER NOT NULL, policy TEXT NOT NULL, arrival TEXT NOT NULL, departure TEXT NOT NULL,
 status TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0, photo INTEGER
);
CREATE TABLE property_images (id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties, url TEXT NOT NULL);
CREATE TABLE amenities (name TEXT PRIMARY KEY);
CREATE TABLE property_amenities (property_id TEXT REFERENCES properties, amenity TEXT REFERENCES amenities, PRIMARY KEY(property_id,amenity));
CREATE TABLE room_types (id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties,name TEXT NOT NULL,capacity INTEGER NOT NULL,rate INTEGER NOT NULL, extra INTEGER NOT NULL);
CREATE TABLE room_units (id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES room_types,label TEXT NOT NULL);
CREATE TABLE rate_calendars (room_id TEXT REFERENCES room_types,day TEXT,rate INTEGER NOT NULL,PRIMARY KEY(room_id,day));
CREATE TABLE inventory_blocks (unit_id TEXT REFERENCES room_units,day TEXT,PRIMARY KEY(unit_id,day));
CREATE TABLE promotions (code TEXT PRIMARY KEY,property_id TEXT REFERENCES properties,percent INTEGER NOT NULL,until_day TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE reservations (
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users,room_id TEXT NOT NULL REFERENCES room_types,
 start_day TEXT NOT NULL,end_day TEXT NOT NULL,adults INTEGER NOT NULL,children INTEGER NOT NULL,quantity INTEGER NOT NULL,
 state TEXT NOT NULL,total INTEGER NOT NULL,price TEXT NOT NULL,policy TEXT NOT NULL,created TEXT NOT NULL
);
CREATE TABLE inventory_holds (reservation_id TEXT PRIMARY KEY REFERENCES reservations,expires TEXT NOT NULL);
CREATE TABLE reservation_rooms (reservation_id TEXT REFERENCES reservations,unit_id TEXT REFERENCES room_units,PRIMARY KEY(reservation_id,unit_id));
CREATE TABLE room_nights (unit_id TEXT REFERENCES room_units,day TEXT,reservation_id TEXT NOT NULL REFERENCES reservations,PRIMARY KEY(unit_id,day));
CREATE INDEX nights_reservation ON room_nights(reservation_id);
CREATE TABLE guests (reservation_id TEXT PRIMARY KEY REFERENCES reservations, name TEXT NOT NULL,phone TEXT NOT NULL,billing TEXT NOT NULL);
CREATE TABLE payments (id TEXT PRIMARY KEY,reservation_id TEXT NOT NULL REFERENCES reservations,amount INTEGER NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE refunds (id TEXT PRIMARY KEY,reservation_id TEXT NOT NULL REFERENCES reservations,amount INTEGER NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE invoices (id TEXT PRIMARY KEY,reservation_id TEXT NOT NULL REFERENCES reservations,amount INTEGER NOT NULL,created TEXT NOT NULL);
CREATE TABLE wishlists (user_id TEXT REFERENCES users,property_id TEXT REFERENCES properties,PRIMARY KEY(user_id,property_id));
CREATE TABLE saved_searches (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users,filters TEXT NOT NULL);
CREATE TABLE reviews (reservation_id TEXT PRIMARY KEY REFERENCES reservations,cleanliness INTEGER NOT NULL,service INTEGER NOT NULL,value_rating INTEGER NOT NULL, comment TEXT NOT NULL,response TEXT,visible INTEGER NOT NULL DEFAULT 1,reported INTEGER NOT NULL DEFAULT 0);
CREATE TABLE loyalty_accounts (user_id TEXT PRIMARY KEY REFERENCES users,earned INTEGER NOT NULL DEFAULT 0);
CREATE TABLE loyalty_transactions (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users,reservation_id TEXT REFERENCES reservations,points INTEGER NOT NULL,reason TEXT NOT NULL,created TEXT NOT NULL,expires TEXT,remaining INTEGER NOT NULL);
CREATE TABLE redemptions (reservation_id TEXT REFERENCES reservations,credit_id TEXT REFERENCES loyalty_transactions,points INTEGER NOT NULL,PRIMARY KEY(reservation_id,credit_id));
CREATE TABLE conversations (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users,property_id TEXT REFERENCES properties,subject TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE messages (id TEXT PRIMARY KEY,conversation_id TEXT NOT NULL REFERENCES conversations,sender TEXT NOT NULL REFERENCES users,body TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE support_tickets (conversation_id TEXT PRIMARY KEY REFERENCES conversations,status TEXT NOT NULL);
CREATE TABLE subscriptions (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users,plan TEXT NOT NULL,amount INTEGER NOT NULL,created TEXT NOT NULL,expires TEXT NOT NULL);
CREATE TABLE notifications (id TEXT PRIMARY KEY,user_id TEXT REFERENCES users,body TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE audit_logs (id TEXT PRIMARY KEY,actor TEXT,action TEXT NOT NULL,resource TEXT NOT NULL,created TEXT NOT NULL);
CREATE INDEX reservation_user ON reservations(user_id);
CREATE INDEX rooms_property ON room_types(property_id);
CREATE INDEX message_thread ON messages(conversation_id);
