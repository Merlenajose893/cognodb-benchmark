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

async function testGraph() {
    try {
        // Clear the previous test graph
        await session.run(`
            MATCH (n)
            DETACH DELETE n
        `);

        console.log("Previous graph cleared");

        // Create graph
        await session.run(`
            CREATE
                (alice:User {name: "Alice"}),
                (bob:User {name: "Bob"}),
                (charlie:User {name: "Charlie"}),
                (david:User {name: "David"}),
                (eve:User {name: "Eve"}),
                (frank:User {name: "Frank"}),

                (alice)-[:KNOWS]->(bob),
                (alice)-[:KNOWS]->(charlie),
                (bob)-[:KNOWS]->(david),
                (charlie)-[:KNOWS]->(eve),
                (david)-[:KNOWS]->(frank)
        `);

        console.log("Graph created");

        // Get all users
        const users = await session.run(`
            MATCH (u:User)
            RETURN u.name AS name
        `);

        console.log("\nUsers:");

        for (const record of users.records) {
            console.log(record.get("name"));
        }

        // 1-hop traversal
        const oneHop = await session.run(`
            MATCH (alice:User {name: "Alice"})-[:KNOWS]->(friend)
            RETURN friend.name AS name
        `);

        console.log("\n1 Hop:");

        for (const record of oneHop.records) {
            console.log(record.get("name"));
        }

        // 2-hop traversal
        const twoHop = await session.run(`
            MATCH (alice:User {name: "Alice"})
                  -[:KNOWS]->(friend)
                  -[:KNOWS]->(friendOfFriend)
            RETURN friendOfFriend.name AS name
        `);

        console.log("\n2 Hop:");

        for (const record of twoHop.records) {
            console.log(record.get("name"));
        }

        // 3-hop traversal
        const threeHop = await session.run(`
            MATCH (alice:User {name: "Alice"})
                  -[:KNOWS]->(friend)
                  -[:KNOWS]->(friendOfFriend)
                  -[:KNOWS]->(friendOfFriendOfFriend)
            RETURN friendOfFriendOfFriend.name AS name
        `);

        console.log("\n3 Hop:");

        for (const record of threeHop.records) {
            console.log(record.get("name"));
        }

    } catch (error) {
        console.error("Graph test failed:", error);
    } finally {
        await session.close();
        await driver.close();
    }
}

testGraph();