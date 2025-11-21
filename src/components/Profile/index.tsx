import type { UserInstance } from "../../models/user";
import AuthSession from "../../utils/session";
import "../profileCalendar.scss";

type ProfileCardProps = {
    profile: UserInstance;
};

const ProfileCard = ({ profile }: ProfileCardProps) => {

const profileName = profile?.name ?? AuthSession.getName()
const roleName = profile?.role?.name ?? AuthSession.getRoles()?.name
const email = profile?.email ?? AuthSession.getEmail()

  return (
    <div className="profile-section">
      <div className="profile-info">
        <h2>Welcome, {profileName}</h2>
        <p>{email}</p>
        <p>{roleName}</p>
      </div>
    </div>
  );
};

export default ProfileCard;