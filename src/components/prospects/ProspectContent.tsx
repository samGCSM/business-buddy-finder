
import { useState, useMemo } from "react";
import ProspectsTable from "./ProspectsTable";
import AddProspectForm from "./AddProspectForm";
import ProspectHeader from "./ProspectHeader";
import type { Prospect } from "@/types/prospects";
import type { User } from "@/types/user";

interface ProspectContentProps {
  prospects: Prospect[];
  showAddForm: boolean;
  onAddFormClose: () => void;
  onProspectAdded: () => void;
  onSentToSalesforce?: (sentIds: string[]) => void;
  userRole: 'admin' | 'supervisor' | 'user' | null;
  currentUser: User | null;
  onUserSelect?: (userId: number) => void;
  supervisedUsers?: User[];
  selectionScope?: number | null;
}

const ProspectContent = ({ 
  prospects, 
  showAddForm, 
  onAddFormClose, 
  onProspectAdded,
  onSentToSalesforce,
  userRole,
  currentUser,
  onUserSelect,
  selectionScope,
  supervisedUsers = []
}: ProspectContentProps) => {
  const [isAddFormVisible, setIsAddFormVisible] = useState(showAddForm);
  const [selectedTerritory, setSelectedTerritory] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const handleAddClick = () => {
    setIsAddFormVisible(true);
  };

  // Get unique territories from prospects
  const territories = Array.from(new Set(prospects.map(p => p.territory).filter(Boolean)));

  // Filter prospects by territory then search
  const territoryFiltered = selectedTerritory === "all"
    ? prospects
    : prospects.filter(p => p.territory === selectedTerritory);

  const filteredProspects = useMemo(() => searchQuery.trim()
    ? territoryFiltered.filter(p => {
        const q = searchQuery.toLowerCase();
        return (
          p.business_name?.toLowerCase().includes(q) ||
          p.email?.toLowerCase().includes(q) ||
          p.owner_name?.toLowerCase().includes(q) ||
          p.phone_number?.toLowerCase().includes(q) ||
          p.business_address?.toLowerCase().includes(q)
        );
      })
    : territoryFiltered, [prospects, searchQuery, selectedTerritory]);

  // Get selected prospects for header actions
  const selectedProspects = filteredProspects.filter(p => selectedIds.has(p.id));

  // Allow all users to add prospects
  const canAddProspects = true;

  return (
    <div className="space-y-6">
      <ProspectHeader 
        onAddClick={handleAddClick}
        onBulkUploadSuccess={onProspectAdded}
        onSentToSalesforce={onSentToSalesforce}
        prospects={filteredProspects}
        selectedProspects={selectedProspects}
        showAddButton={canAddProspects}
        userId={currentUser?.id}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedTerritory={selectedTerritory}
        onTerritoryChange={setSelectedTerritory}
        territories={territories}
        userRole={userRole}
        supervisedUsers={supervisedUsers}
        currentUser={currentUser}
        onUserSelect={onUserSelect}
      />
      {isAddFormVisible && (
        <AddProspectForm
          onClose={() => {
            setIsAddFormVisible(false);
            onAddFormClose();
          }}
          onSuccess={() => {
            setIsAddFormVisible(false);
            onProspectAdded();
          }}
          userRole={userRole}
        />
      )}
      <ProspectsTable 
        prospects={filteredProspects}
        onUpdate={onProspectAdded}
        onSentToSalesforce={onSentToSalesforce}
        onSelectionChange={setSelectedIds}
        resetKey={`${selectionScope}|${selectedTerritory}|${searchQuery}`}
      />
    </div>
  );
};

export default ProspectContent;
