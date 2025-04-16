import JSZip from "jszip";
import fs from "fs";
import https from "https";
import path from "path"; // Import path module to handle directory paths

function fetchUrlToBuffer(url: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`Request Failed. Status Code: ${res.statusCode}`));
          res.resume();
          return;
        }
        const data: Uint8Array[] = [];
        res.on("data", (chunk) => data.push(chunk));
        res.on("end", () => resolve(Buffer.concat(data)));
      })
      .on("error", (err) => reject(err));
  });
}

export async function uploadSitemapToNuxtServer(url: string): Promise<void> {
  try {
    // Fetch the zip file from the server using https
    const buffer = await fetchUrlToBuffer(url);

    // Load JSZip and unzip
    const zip = await JSZip.loadAsync(buffer);
    const arr: string[] = [];

    // Iterate over the files in the zip
    zip.forEach((relativePath, _zipEntry) => {
      arr.push(`https://www.clinicspots.com/api/sitemap/${relativePath}`);
    });

    // Specify the directory path where the file should be saved
    const directoryPath = path.join(__dirname, "../../../clinicspots-frontend"); // Change "output" to your desired directory name

    // Ensure the directory exists
    if (!fs.existsSync(directoryPath)) {
      fs.mkdirSync(directoryPath, { recursive: true });
    }

    // Define the full file path
    const filePath = path.join(directoryPath, "sitemapArr.js");

    // Format and write the content to the file path
    const content = `export const sitemapArr = ${JSON.stringify(arr)};`;
    fs.writeFileSync(filePath, content, "utf8");
    // console.log("File written successfully at:", filePath);
  } catch (error) {
    console.error("Error downloading or unzipping:", error);
  }
}
