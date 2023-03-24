// hello_algolia.js
const algoliasearch = require("algoliasearch");

// Connect and authenticate with your Algolia app
const client = algoliasearch("JV59HL6XGM", "3f83ae86538eba502ccc799d1ca791a0");

// Create a new index and add a record
const index = client.initIndex("testing_search");

// Search for "query string" in the index "contacts"
index.search("arun").then(({ hits }) => {
  console.log(hits);
});

// Perform the same search, but only retrieve 50 results
// Return only the attributes "firstname" and "lastname"
index
  .search("arun", {
    attributesToRetrieve: ["first_name", "last_name"],
    hitsPerPage: 50,
  })
  .then(({ hits }) => {
    console.log(hits);
  });
