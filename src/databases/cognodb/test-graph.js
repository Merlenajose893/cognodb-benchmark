import dotenv from "dotenv";
import neo4j from "neo4j-driver";
dotenv.config();
const driver=neo4j.driver(
    process.env.COGNODB_URI,
    neo4j.auth.basic(
        process.env.COGNODB_USERNAME,
        process.env.COGNODB_PASSWORD
    )
);

const session=driver.session();
async function testGraph() {
    try {
        await session.run(`CREATE (alice:User {name:"Alice"}),(bob:User {name:"Bob"}),(charlie:User {name:"Charlie"}),(david:User {name:"David"}),(eve:User {name:"Eve"}),(alice)-[:KNOWS]->(bob),(alice)-[:KNOWS]->(charlie),(bob)-[:KNOWS]->(david),(charlie)-[:KNOWS]->(eve)`)
        console.log("Graph created");
        const users=await session.run(`MATCH(u:User) RETURN u.name AS name`)
        // console.log(users);
        for(let record of users.records)
        {
            console.log(record.get("name"));
            
        }
        const oneHop=await session.run(`MATCH (alice:User {name:"Alice"})-[:KNOWS]->(friend) RETURN friend.name AS name`)
        console.log("1 Hop");

        for(let record of oneHop.records)
        {
            console.log(record.get("name"));
            
        }
        const twoHop=await session.run(`MATCH (alice:User {name:"Alice"})-[:KNOWS]->(friend)-[:KNOWS]->(friendOfFriend) RETURN friendOfFriend.name AS name`);
        console.log("2 Hop");
        
        for(let record of twoHop.records)
        {
            console.log(record.get("name"));
            
        }
        


        
        
    } catch (error) {
        console.log(error);
        
    }
    finally{
        await session.close();
        await driver.close()
    }
}
testGraph();