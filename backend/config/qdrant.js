import { QdrantClient } from "@qdrant/js-client-rest";
import kbConfig from "./kbAI.config.js";

const qdrantClient = new QdrantClient({
    url: kbConfig.qdrant.url,
    ...(kbConfig.qdrant.apiKey
        ? { apiKey: kbConfig.qdrant.apiKey }
        : {}),
});

const COLLECTION = kbConfig.qdrant.collection;

console.log("========== QDRANT CONFIG ==========");
console.log("Collection:", COLLECTION);
console.log("Embedding Provider:", kbConfig.embedding.provider);
console.log("Embedding Model:", kbConfig.embedding.model);
console.log("Embedding Dimensions:", kbConfig.embedding.dimensions);
console.log("===================================");

const REQUIRED_PAYLOAD_INDEXES = [
    { field_name: "status", field_schema: "keyword" },
    { field_name: "aiEnabled", field_schema: "bool" },
    { field_name: "visibility", field_schema: "keyword" },
    { field_name: "category", field_schema: "keyword" },
    { field_name: "assetId", field_schema: "keyword" },
    { field_name: "knowledgeBaseId", field_schema: "keyword" },
];

const collectionExists = async () => {
    try {
        await qdrantClient.getCollection(COLLECTION);
        return true;
    } catch (error) {
        if (
            error?.status === 404 ||
            error?.statusCode === 404
        ) {
            return false;
        }

        throw error;
    }
};

const ensurePayloadIndexes = async () => {
    const collection = await qdrantClient.getCollection(COLLECTION);
    const existingSchema = collection?.payload_schema || {};

    for (const index of REQUIRED_PAYLOAD_INDEXES) {
        const existingIndex = existingSchema[index.field_name];

        if (existingIndex) continue;

        await qdrantClient.createPayloadIndex(COLLECTION, {
            field_name: index.field_name,
            field_schema: index.field_schema,
            wait: true,
        });

        console.log(`[QDRANT] Payload index created: ${index.field_name}`);
    }
};

export const initializeKnowledgeBaseCollection = async () => {
    if (!kbConfig.enabled) {
        console.log("[QDRANT] Knowledge Base AI disabled.");
        return;
    }

    const exists = await collectionExists();

    if (!exists) {
        await qdrantClient.createCollection(COLLECTION, {
            vectors: {
                size: kbConfig.embedding.dimensions,
                distance: "Cosine",
            },
        });

        console.log(`[QDRANT] Gemini collection created: ${COLLECTION}`);
    } else {
        const collection = await qdrantClient.getCollection(COLLECTION);
        const existingSize = collection?.config?.params?.vectors?.size;

        if (existingSize && existingSize !== kbConfig.embedding.dimensions) {
            throw new Error(`Qdrant dimension mismatch. Existing: ${existingSize}, configured: ${kbConfig.embedding.dimensions}. Use a separate collection for the new embedding model.`);
        }

        console.log(`[QDRANT] Collection exists: ${COLLECTION}`);
    }

    await ensurePayloadIndexes();

    console.log("[QDRANT] Payload indexes verified.");
};

export default qdrantClient;
