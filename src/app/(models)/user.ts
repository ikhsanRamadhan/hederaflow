import mongoose, { Schema } from "mongoose";

const userSchema = new Schema(
    {
        wallet: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
    },
    {
        timestamps: true
    }
);

const User = mongoose.models.User || mongoose.model("User", userSchema);
export default User;