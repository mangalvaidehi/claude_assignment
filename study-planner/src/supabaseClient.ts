import { createClient } from '@supabase/supabase-js'

const supabaseUrl = "https://tirzfwzrtdiudqsbbvhs.supabase.co"
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRpcnpmd3pydGRpdWRxc2JidmhzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYyODEwNjIsImV4cCI6MjA5MTg1NzA2Mn0.LXlXsXmJMy5rL0GbwGbVW9eElPUb2ZQ2HoUshAge7cY"

export const supabase = createClient(supabaseUrl, supabaseKey)
