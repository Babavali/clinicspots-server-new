import axios from "axios";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";

export async function sendNewLeadMessageToDoctors(
  name: string,
  message: string,
  widgetKey: string
) {
  try {
    const url = `https://clinicspots.com/doctor-analytics/${widgetKey}`;
    const staticString = `Hello Doctor, You've received a new lead and its details are as follows!. Please check the lead and respond to it as soon as possible.`;
    const urlMessage = `

Name: ${name || "User"}
Message: ${message || "Contact"}

`;
    const newMessage = `You can check all your leads here: ${url}
Thank you!
Team ClinicSpots.`;
    const message1 = await axios.post(
      `https://lokalreach.com/api/send?number=919721539191&type=text&message=${encodeURIComponent(
        staticString + urlMessage + newMessage
      )}&instance_id=65DC3F6B35809&access_token=65c2623c3679b`
    );
    console.log(message1);
  } catch (err: any) {
    handleDbException(err);
  }
}
