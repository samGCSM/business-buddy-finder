import { Button } from "@/components/ui/button";
import { Home, Search, Plus, Users, Phone } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";

interface DesktopNavigationProps {
  isAdmin: boolean;
  onLogout: () => Promise<void>;
}

const DesktopNavigation = ({ isAdmin, onLogout }: DesktopNavigationProps) => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className="hidden md:flex space-x-4">
      <Button variant="outline" onClick={() => navigate('/')}>
        <Home className="h-4 w-4 mr-2" />
        Home
      </Button>
      <Button variant="outline" onClick={() => navigate('/bulk-search')}>
        <Search className="h-4 w-4 mr-2" />
        Search
      </Button>
      <Button 
        variant="outline" 
        onClick={() => navigate('/prospects')}
        className="flex items-center gap-2"
      >
        <Plus className="h-4 w-4" />
        Prospect List
      </Button>
      <Button 
        variant="outline" 
        onClick={() => navigate('/calls')}
        className="flex items-center gap-2"
      >
        <Phone className="h-4 w-4" />
        Calls Report
      </Button>
      {isAdmin && (
        <Button 
          variant="outline" 
          onClick={() => navigate('/users')}
          className="flex items-center gap-2"
        >
          <Users className="h-4 w-4" />
          Manage Users
        </Button>
      )}
      <Button variant="outline" onClick={() => navigate('/profile')}>
        Profile
      </Button>
      <Button variant="destructive" onClick={onLogout}>
        Logout
      </Button>
    </div>
  );
};

export default DesktopNavigation;