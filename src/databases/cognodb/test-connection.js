import dotenv from "dotenv";
import neo4j from "neo4j-driver";

dotenv.config();

const driver = neo4j.driver(
    process.env.COGNODB_URI,
    neo4j.auth.basic(
        process.env.COGNODB_USERNAME,
        process.env.COGNODB_PASSWORD
    )
);

const session = driver.session();

async function testConnection() {
    try {
        const result = await session.run(
            'RETURN "CognoDB running" AS message'
        );

        console.log(result.records[0].get("message"));
    } catch (error) {
        console.error(error);
    } finally {
        await session.close();
        await driver.close();
    }
}

testConnection();