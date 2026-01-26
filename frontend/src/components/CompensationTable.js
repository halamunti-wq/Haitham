import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Save, Loader2, Calculator, RefreshCw } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export default function CompensationTable({ user, token }) {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [balances, setBalances] = useState([]);
  const [totals, setTotals] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState({});
  const [editedRows, setEditedRows] = useState({});
  
  const isAdmin = user.role === "admin";
  
  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };
  
  // Years for selector
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 2040 - currentYear + 1 }, (_, i) => currentYear + i);
  
  // Fetch compensation data
  const fetchCompensation = useCallback(async () => {
    setLoading(true);
    try {
      const response = await axios.get(
        `${API}/compensation?year=${selectedYear}&month=${selectedMonth}`,
        config
      );
      setBalances(response.data.balances || []);
      setTotals(response.data.totals || {});
      setEditedRows({});
    } catch (error) {
      console.error("Error fetching compensation:", error);
      let errorMsg = "Failed to load compensation data";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  }, [selectedYear, selectedMonth, token]);
  
  useEffect(() => {
    fetchCompensation();
  }, [fetchCompensation]);
  
  // Handle field change
  const handleFieldChange = (userId, field, value) => {
    setEditedRows(prev => ({
      ...prev,
      [userId]: {
        ...prev[userId],
        [field]: field === "notes" ? value : parseInt(value) || 0
      }
    }));
  };
  
  // Get current value (edited or original)
  const getValue = (balance, field) => {
    if (editedRows[balance.user_id] && editedRows[balance.user_id][field] !== undefined) {
      return editedRows[balance.user_id][field];
    }
    return balance[field];
  };
  
  // Check if row has been edited
  const isRowEdited = (userId) => {
    return editedRows[userId] && Object.keys(editedRows[userId]).length > 0;
  };
  
  // Compute remaining with edits
  const computeRemaining = (balance) => {
    const opening = getValue(balance, "opening_balance");
    const added = getValue(balance, "added");
    const deducted = getValue(balance, "deducted");
    const used = balance.used_comp_days;
    return opening + added - deducted - used;
  };
  
  // Save single row
  const saveRow = async (balance) => {
    const userId = balance.user_id;
    setSaving(prev => ({ ...prev, [userId]: true }));
    
    try {
      const data = {
        user_id: userId,
        year: selectedYear,
        month: selectedMonth,
        opening_balance: getValue(balance, "opening_balance"),
        added: getValue(balance, "added"),
        deducted: getValue(balance, "deducted"),
        notes: getValue(balance, "notes")
      };
      
      await axios.put(`${API}/compensation`, data, config);
      
      toast.success(`Saved compensation for ${balance.user_name}`);
      
      // Clear edited state for this row
      setEditedRows(prev => {
        const newState = { ...prev };
        delete newState[userId];
        return newState;
      });
      
      // Refresh data
      fetchCompensation();
    } catch (error) {
      console.error("Error saving compensation:", error);
      let errorMsg = "Failed to save compensation";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
    } finally {
      setSaving(prev => ({ ...prev, [userId]: false }));
    }
  };
  
  // Bulk save all edited rows
  const saveAllEdited = async () => {
    const editedUserIds = Object.keys(editedRows);
    if (editedUserIds.length === 0) {
      toast.info("No changes to save");
      return;
    }
    
    setSaving(prev => {
      const newState = { ...prev };
      editedUserIds.forEach(id => newState[id] = true);
      return newState;
    });
    
    try {
      const updates = editedUserIds.map(userId => {
        const balance = balances.find(b => b.user_id === userId);
        return {
          user_id: userId,
          year: selectedYear,
          month: selectedMonth,
          opening_balance: getValue(balance, "opening_balance"),
          added: getValue(balance, "added"),
          deducted: getValue(balance, "deducted"),
          notes: getValue(balance, "notes")
        };
      });
      
      const response = await axios.put(`${API}/compensation/bulk`, updates, config);
      
      toast.success(`Saved ${response.data.updated_count} compensation records`);
      
      // Clear all edited states
      setEditedRows({});
      
      // Refresh data
      fetchCompensation();
    } catch (error) {
      console.error("Error bulk saving compensation:", error);
      let errorMsg = "Failed to save compensation";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
    } finally {
      setSaving({});
    }
  };
  
  const hasEdits = Object.keys(editedRows).length > 0;

  return (
    <Card className="mt-6" data-testid="compensation-table">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="w-5 h-5" />
              Compensation Balance
            </CardTitle>
            <CardDescription>
              Track compensation days per user. Used days are auto-calculated from roster &quot;C&quot; cells.
            </CardDescription>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Month Selector */}
            <Select 
              value={String(selectedMonth)} 
              onValueChange={(v) => setSelectedMonth(parseInt(v))}
            >
              <SelectTrigger className="w-[140px]" data-testid="comp-month-selector">
                <SelectValue placeholder="Select month" />
              </SelectTrigger>
              <SelectContent>
                {MONTH_NAMES.map((name, idx) => (
                  <SelectItem key={idx + 1} value={String(idx + 1)}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Year Selector */}
            <Select 
              value={String(selectedYear)} 
              onValueChange={(v) => setSelectedYear(parseInt(v))}
            >
              <SelectTrigger className="w-[100px]" data-testid="comp-year-selector">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                {years.map(year => (
                  <SelectItem key={year} value={String(year)}>
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            {/* Refresh Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={fetchCompensation}
              disabled={loading}
              data-testid="comp-refresh-btn"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            
            {/* Bulk Save Button (Admin only) */}
            {isAdmin && hasEdits && (
              <Button
                onClick={saveAllEdited}
                disabled={Object.values(saving).some(v => v)}
                data-testid="comp-save-all-btn"
              >
                <Save className="w-4 h-4 mr-2" />
                Save All ({Object.keys(editedRows).length})
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin mr-2" />
            <span>Loading compensation data...</span>
          </div>
        ) : balances.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No compensation data found for {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted/50">
                  <th className="border p-2 text-left font-medium">Employee</th>
                  <th className="border p-2 text-center font-medium w-24">Opening</th>
                  <th className="border p-2 text-center font-medium w-24">Added</th>
                  <th className="border p-2 text-center font-medium w-24">Deducted</th>
                  <th className="border p-2 text-center font-medium w-24">
                    <span className="text-blue-600">Used (C)</span>
                  </th>
                  <th className="border p-2 text-center font-medium w-24">
                    <span className="text-green-600">Remaining</span>
                  </th>
                  <th className="border p-2 text-left font-medium">Notes</th>
                  {isAdmin && <th className="border p-2 text-center font-medium w-20">Action</th>}
                </tr>
              </thead>
              <tbody>
                {balances.map(balance => {
                  const remaining = computeRemaining(balance);
                  const edited = isRowEdited(balance.user_id);
                  const isSaving = saving[balance.user_id];
                  
                  return (
                    <tr 
                      key={balance.user_id} 
                      className={`hover:bg-muted/30 ${edited ? 'bg-yellow-50' : ''}`}
                    >
                      <td className="border p-2 font-medium">
                        {balance.user_name}
                        {edited && (
                          <Badge variant="outline" className="ml-2 text-xs">
                            Edited
                          </Badge>
                        )}
                      </td>
                      <td className="border p-1 text-center">
                        {isAdmin ? (
                          <Input
                            type="number"
                            className="w-20 h-8 text-center mx-auto"
                            value={getValue(balance, "opening_balance")}
                            onChange={(e) => handleFieldChange(balance.user_id, "opening_balance", e.target.value)}
                            data-testid={`comp-opening-${balance.user_id}`}
                          />
                        ) : (
                          <span>{balance.opening_balance}</span>
                        )}
                      </td>
                      <td className="border p-1 text-center">
                        {isAdmin ? (
                          <Input
                            type="number"
                            className="w-20 h-8 text-center mx-auto"
                            value={getValue(balance, "added")}
                            onChange={(e) => handleFieldChange(balance.user_id, "added", e.target.value)}
                            data-testid={`comp-added-${balance.user_id}`}
                          />
                        ) : (
                          <span>{balance.added}</span>
                        )}
                      </td>
                      <td className="border p-1 text-center">
                        {isAdmin ? (
                          <Input
                            type="number"
                            className="w-20 h-8 text-center mx-auto"
                            value={getValue(balance, "deducted")}
                            onChange={(e) => handleFieldChange(balance.user_id, "deducted", e.target.value)}
                            data-testid={`comp-deducted-${balance.user_id}`}
                          />
                        ) : (
                          <span>{balance.deducted}</span>
                        )}
                      </td>
                      <td className="border p-2 text-center">
                        <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                          {balance.used_comp_days}
                        </Badge>
                      </td>
                      <td className="border p-2 text-center">
                        <Badge 
                          variant={remaining >= 0 ? "default" : "destructive"}
                          className={remaining >= 0 ? "bg-green-100 text-green-700" : ""}
                        >
                          {remaining}
                        </Badge>
                      </td>
                      <td className="border p-1">
                        {isAdmin ? (
                          <Input
                            type="text"
                            className="h-8 text-sm"
                            placeholder="Notes..."
                            value={getValue(balance, "notes") || ""}
                            onChange={(e) => handleFieldChange(balance.user_id, "notes", e.target.value)}
                            data-testid={`comp-notes-${balance.user_id}`}
                          />
                        ) : (
                          <span className="text-sm text-muted-foreground">{balance.notes}</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="border p-1 text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => saveRow(balance)}
                            disabled={!edited || isSaving}
                            data-testid={`comp-save-${balance.user_id}`}
                          >
                            {isSaving ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Save className="w-4 h-4" />
                            )}
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-muted font-medium">
                  <td className="border p-2">Totals</td>
                  <td className="border p-2 text-center">{totals.total_opening || 0}</td>
                  <td className="border p-2 text-center">{totals.total_added || 0}</td>
                  <td className="border p-2 text-center">{totals.total_deducted || 0}</td>
                  <td className="border p-2 text-center">
                    <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                      {totals.total_used || 0}
                    </Badge>
                  </td>
                  <td className="border p-2 text-center">
                    <Badge 
                      variant={(totals.total_remaining || 0) >= 0 ? "default" : "destructive"}
                      className={(totals.total_remaining || 0) >= 0 ? "bg-green-100 text-green-700" : ""}
                    >
                      {totals.total_remaining || 0}
                    </Badge>
                  </td>
                  <td className="border p-2" colSpan={isAdmin ? 2 : 1}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
