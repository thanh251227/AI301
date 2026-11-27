require 'webrick'
require 'net/http'
require 'uri'
require 'json'

port = 3000
root = File.expand_path(__dir__)

# Load API Key from environment or default
api_key = ENV['GEMINI_API_KEY'] || 'AQ.Ab8RN6Kly51od0lttbbGf2Dm-0Sk0CbmNSa_id0QgO23QT-E6A'

class ApiProxyServlet < WEBrick::HTTPServlet::AbstractServlet
  def initialize(server, api_key)
    super(server)
    @api_key = api_key
  end

  def do_POST(req, res)
    res['Access-Control-Allow-Origin'] = '*'
    res['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
    res['Access-Control-Allow-Headers'] = 'Content-Type'
    res['Content-Type'] = 'application/json; charset=utf-8'

    begin
      payload = JSON.parse(req.body)
      prompt = payload['prompt'] || "Phân tích yêu cầu bán hàng B2B"
      model = payload['model'] || "gemini-2.5-flash-lite"

      uri = URI("https://generativelanguage.googleapis.com/v1beta/models/#{model}:generateContent?key=#{@api_key}")
      http = Net::HTTP.new(uri.host, uri.port)
      http.use_ssl = true
      http.open_timeout = 10
      http.read_timeout = 25

      gemini_req = Net::HTTP::Post.new(uri.request_uri, { 'Content-Type' => 'application/json' })
      gemini_req.body = {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ]
      }.to_json

      gemini_res = http.request(gemini_req)
      res.status = gemini_res.code.to_i
      res.body = gemini_res.body
    rescue => e
      res.status = 500
      res.body = { error: e.message }.to_json
    end
  end

  def do_OPTIONS(req, res)
    res['Access-Control-Allow-Origin'] = '*'
    res['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
    res['Access-Control-Allow-Headers'] = 'Content-Type'
    res.status = 200
    res.body = ''
  end
end

class CustomFileHandler < WEBrick::HTTPServlet::AbstractServlet
  def initialize(server, root)
    super(server)
    @root = root
  end

  def do_GET(req, res)
    clean_path = URI.decode_www_form_component(req.path)
    rel_path = (clean_path == '/' || clean_path.empty?) ? 'index.html' : clean_path.sub(%r{^/}, '')
    file_path = File.join(@root, rel_path)

    if File.file?(file_path)
      ext = File.extname(file_path).sub(/^\./, '').downcase
      mime = case ext
             when 'html' then 'text/html; charset=utf-8'
             when 'js'   then 'application/javascript; charset=utf-8'
             when 'css'  then 'text/css; charset=utf-8'
             when 'csv'  then 'text/csv; charset=utf-8'
             when 'json' then 'application/json; charset=utf-8'
             when 'png'  then 'image/png'
             when 'jpg', 'jpeg' then 'image/jpeg'
             when 'webp' then 'image/webp'
             else 'application/octet-stream'
             end
      res.status = 200
      res['Content-Type'] = mime
      res['Access-Control-Allow-Origin'] = '*'
      res.body = File.binread(file_path)
    else
      res.status = 404
      res['Content-Type'] = 'text/plain; charset=utf-8'
      res.body = "File not found: #{rel_path}"
    end
  end
end

server = WEBrick::HTTPServer.new(
  Port: port,
  BindAddress: '0.0.0.0',
  Logger: WEBrick::Log.new(STDOUT, WEBrick::Log::INFO),
  AccessLog: [[STDOUT, WEBrick::AccessLog::COMBINED_LOG_FORMAT]]
)

server.mount '/api/gemini', ApiProxyServlet, api_key
server.mount '/', CustomFileHandler, root

trap('INT') { server.shutdown }
trap('TERM') { server.shutdown }

puts "\n"
puts "=" * 60
puts "🚀 MINH AN COMPANY - AI AGENT B2B SYSTEM RUNNING!"
puts "📍 URL: http://localhost:#{port}"
puts "🔑 Gemini API Key: #{api_key[0..7]}...#{api_key[-6..-1]} (INTEGRATED)"
puts "📂 DocumentRoot: #{root}"
puts "=" * 60
puts "\n"

server.start
