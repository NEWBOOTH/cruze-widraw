import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

// Open the database (it creates it if it doesn't exist)
const db = SQLite.openDatabaseSync('ghanarewards.db');

export const initDB = () => {
  // Create the points table if it doesn't exist
  db.execSync(`
    CREATE TABLE IF NOT EXISTS user_data (
      id INTEGER PRIMARY KEY NOT NULL, 
      points INTEGER DEFAULT 0
    );
  `);

  // Check if we need to insert the first row
  const result = db.getAllSync('SELECT * FROM user_data');
  if (result.length === 0) {
    db.runSync('INSERT INTO user_data (id, points) VALUES (1, 0)');
  }
};

// Function to get points
export const getPoints = () => {
  const row = db.getFirstSync('SELECT points FROM user_data WHERE id = 1');
  return row ? row.points : 0;
};

// Function to update points
export const updatePointsInDB = (newPoints) => {
  db.runSync('UPDATE user_data SET points = ? WHERE id = 1', [newPoints]);
};
