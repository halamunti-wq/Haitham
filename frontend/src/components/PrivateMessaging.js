import { useState, useEffect } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { Mail, Send } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function PrivateMessaging({ user, token, workers }) {
  const [messages, setMessages] = useState([]);
  const [sentMessages, setSentMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [messageData, setMessageData] = useState({ to_user_id: "", content: "" });

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  useEffect(() => {
    fetchMessages();
  }, []);

  const fetchMessages = async () => {
    try {
      const [receivedRes, sentRes] = await Promise.all([
        axios.get(`${API}/messages/private/my-messages`, config),
        user.role === "admin" ? axios.get(`${API}/messages/private/sent`, config) : Promise.resolve({ data: [] })
      ]);
      setMessages(receivedRes.data);
      setSentMessages(sentRes.data);
    } catch (error) {
      console.error("Error fetching messages:", error);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/messages/private`, messageData, config);
      toast.success("Message sent!");
      setDialogOpen(false);
      setMessageData({ to_user_id: "", content: "" });
      fetchMessages();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to send message");
    } finally {
      setLoading(false);
    }
  };

  const markAsRead = async (messageId) => {
    try {
      await axios.put(`${API}/messages/private/${messageId}/read`, {}, config);
      fetchMessages();
    } catch (error) {
      console.error("Error marking message as read:", error);
    }
  };

  const formatDateTime = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="space-y-4">
      {user.role === "admin" && (
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold tracking-tight">Private Messages</h2>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="send-private-message-btn">
                <Send className="w-4 h-4 mr-2" />
                Send Private Message
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Send Private Message</DialogTitle>
                <DialogDescription>Send a message to a specific employee</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSendMessage} className="space-y-4">
                <div className="space-y-2">
                  <Label>Recipient</Label>
                  <Select value={messageData.to_user_id} onValueChange={(value) => setMessageData({ ...messageData, to_user_id: value })}>
                    <SelectTrigger data-testid="message-recipient-select">
                      <SelectValue placeholder="Select employee" />
                    </SelectTrigger>
                    <SelectContent>
                      {workers.map((worker) => (
                        <SelectItem key={worker.id} value={worker.id}>{worker.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Message</Label>
                  <Textarea
                    placeholder="Type your message..."
                    value={messageData.content}
                    onChange={(e) => setMessageData({ ...messageData, content: e.target.value })}
                    required
                    rows={5}
                    data-testid="private-message-content"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading} data-testid="submit-private-message-btn">
                  Send Message
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}

      <div>
        <h3 className="text-lg font-semibold mb-3">Received Messages</h3>
        <div className="grid gap-4">
          {messages.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No messages yet
              </CardContent>
            </Card>
          ) : (
            messages.map((message) => (
              <Card key={message.id} className={!message.read ? "border-l-4 border-primary" : ""} data-testid={`private-message-${message.id}`}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Mail className="w-5 h-5 text-primary" />
                      <CardTitle className="text-lg">From {message.from_admin_name}</CardTitle>
                    </div>
                    {!message.read && <Badge>New</Badge>}
                  </div>
                  <CardDescription>{formatDateTime(message.sent_time)}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="leading-relaxed mb-4">{message.content}</p>
                  {!message.read && (
                    <Button size="sm" onClick={() => markAsRead(message.id)} data-testid={`mark-read-${message.id}`}>
                      Mark as Read
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {user.role === "admin" && sentMessages.length > 0 && (
        <div className="mt-8">
          <h3 className="text-lg font-semibold mb-3">Sent Messages</h3>
          <div className="grid gap-4">
            {sentMessages.map((message) => (
              <Card key={message.id} data-testid={`sent-message-${message.id}`}>
                <CardHeader>
                  <CardTitle className="text-lg">To {message.to_user_name}</CardTitle>
                  <CardDescription>{formatDateTime(message.sent_time)}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="leading-relaxed">{message.content}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}