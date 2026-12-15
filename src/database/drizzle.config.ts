import { defineConfig } from 'drizzle-kit';
import { config } from 'dotenv'

config({
    path: '.env.local'
})

console.log(process.env.DATABASE_URL)

export default defineConfig({
    dialect: 'postgresql',
    schema: './src/database/schema.ts',
    out: './src/database/migrations',
    dbCredentials: {
        url: process.env.DATABASE_URL!,
    },
});
