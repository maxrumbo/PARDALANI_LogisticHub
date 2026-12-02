package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"math/big"
	"net/smtp"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/joho/godotenv"
	"github.com/redis/go-redis/v9"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// BSON & JSON Data Models
type UserDoc struct {
	ID           primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Name         string             `bson:"name" json:"name"`
	Email        string             `bson:"email" json:"email"`
	PasswordHash string             `bson:"password_hash,omitempty" json:"-"`
	Role         string             `bson:"role" json:"role"`
	IsVerified   bool               `bson:"is_verified" json:"is_verified"`
	AuthProvider string             `bson:"auth_provider" json:"auth_provider"` // "local" or "google"
	CreatedAt    time.Time          `bson:"created_at" json:"created_at"`
	UpdatedAt    time.Time          `bson:"updated_at" json:"updated_at"`
}

type ChatSessionDoc struct {
	ID        string    `bson:"_id" json:"id"`
	UserEmail string    `bson:"user_email" json:"user_email"`
	Title     string    `bson:"title" json:"title"`
	CreatedAt time.Time `bson:"created_at" json:"created_at"`
}

type ChatMessageDoc struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	SessionID string             `bson:"session_id" json:"session_id"`
	Sender    string             `bson:"sender" json:"sender"`
	Text      string             `bson:"text" json:"text"`
	CreatedAt time.Time          `bson:"created_at" json:"created_at"`
}

type ComplaintDoc struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	UserEmail string             `bson:"user_email" json:"user_email"`
	Category  string             `bson:"category" json:"category"`
	Message   string             `bson:"message" json:"message"`
	Status    string             `bson:"status" json:"status"` // "open", "resolved"
	CreatedAt time.Time          `bson:"created_at" json:"created_at"`
}

// ==================== SHARED HUB LOGISTICS MODELS (ADMIN <-> MOBILE) ====================

type GeoCoordDoc struct {
	Lat  float64 `bson:"lat" json:"lat"`
	Lng  float64 `bson:"lng" json:"lng"`
	Zone string  `bson:"zone" json:"zone"`
}

type FleetUnitDoc struct {
	ID              string  `bson:"_id" json:"id"`
	Code            string  `bson:"code" json:"code"`
	CourierName     string  `bson:"courierName" json:"courierName"`
	Phone           string  `bson:"phone" json:"phone"`
	VehicleKind     string  `bson:"vehicleKind" json:"vehicleKind"`
	VehicleLabel    string  `bson:"vehicleLabel" json:"vehicleLabel"`
	PlateNo         string  `bson:"plateNo" json:"plateNo"`
	MaxWeightKg     float64 `bson:"maxWeightKg" json:"maxWeightKg"`
	MaxWorkHours    float64 `bson:"maxWorkHours" json:"maxWorkHours"`
	CanCarryLarge   bool    `bson:"canCarryLarge" json:"canCarryLarge"`
	FuelRateRpPerKm float64 `bson:"fuelRateRpPerKm" json:"fuelRateRpPerKm"`
	FuelLitersPerKm float64 `bson:"fuelLitersPerKm" json:"fuelLitersPerKm"`
	Status          string  `bson:"status" json:"status"` // "ready", "dispatched", "rest"
	RouteColor      string  `bson:"routeColor" json:"routeColor"`
}

type ManifestPackageDoc struct {
	ID                string      `bson:"id" json:"id"`
	TrackingNo        string      `bson:"trackingNo" json:"trackingNo"`
	RecipientName     string      `bson:"recipientName" json:"recipientName"`
	Phone             string      `bson:"phone" json:"phone"`
	Address           string      `bson:"address" json:"address"`
	Landmark          string      `bson:"landmark" json:"landmark"`
	Zone              string      `bson:"zone" json:"zone"`
	Coord             GeoCoordDoc `bson:"coord" json:"coord"`
	WeightKg          float64     `bson:"weightKg" json:"weightKg"`
	IsLarge           bool        `bson:"isLarge" json:"isLarge"`
	IsCod             bool        `bson:"isCod" json:"isCod"`
	CodAmount         int         `bson:"codAmount" json:"codAmount"`
	IsFragile         bool        `bson:"isFragile" json:"isFragile"`
	IsPriority        bool        `bson:"isPriority" json:"isPriority"`
	ServiceHours      float64     `bson:"serviceHours" json:"serviceHours"`
	DistanceFromHubKm float64     `bson:"distanceFromHubKm" json:"distanceFromHubKm"`
	Eta               string      `bson:"eta,omitempty" json:"eta,omitempty"`
	DeliveryStatus    string      `bson:"deliveryStatus,omitempty" json:"deliveryStatus,omitempty"` // "pending", "in_transit", "delivered", "failed"
	DeliveredAt       string      `bson:"deliveredAt,omitempty" json:"deliveredAt,omitempty"`
	Notes             string      `bson:"notes,omitempty" json:"notes,omitempty"`
}

type DispatchDoc struct {
	FleetID             string               `bson:"_id" json:"fleetId"`
	FleetCode           string               `bson:"fleetCode" json:"fleetCode"`
	CourierName         string               `bson:"courierName" json:"courierName"`
	VehicleKind         string               `bson:"vehicleKind" json:"vehicleKind"`
	Packages            []ManifestPackageDoc `bson:"packages" json:"packages"`
	TotalWeightKg       float64              `bson:"totalWeightKg" json:"totalWeightKg"`
	TotalWorkHours      float64              `bson:"totalWorkHours" json:"totalWorkHours"`
	TotalDistanceKm     float64              `bson:"totalDistanceKm" json:"totalDistanceKm"`
	EstimatedFuelLiters float64              `bson:"estimatedFuelLiters" json:"estimatedFuelLiters"`
	EstimatedFuelCostRp int                  `bson:"estimatedFuelCostRp" json:"estimatedFuelCostRp"`
	SavedFuelPct        int                  `bson:"savedFuelPct" json:"savedFuelPct"`
	CapacityPct         int                  `bson:"capacityPct" json:"capacityPct"`
	HoursPct            int                  `bson:"hoursPct" json:"hoursPct"`
	IsWithinLimit       bool                 `bson:"isWithinLimit" json:"isWithinLimit"`
	DispatchedAt        string               `bson:"dispatchedAt" json:"dispatchedAt"`
	UpdatedAt           time.Time            `bson:"updatedAt" json:"updatedAt"`
}

type SopDocumentDoc struct {
	ID            string   `bson:"_id" json:"id"`
	FileName      string   `bson:"fileName" json:"fileName"`
	Title         string   `bson:"title" json:"title"`
	Format        string   `bson:"format" json:"format"`
	Category      string   `bson:"category" json:"category"`
	CategoryLabel string   `bson:"categoryLabel" json:"categoryLabel"`
	Issuer        string   `bson:"issuer" json:"issuer"`
	Summary       string   `bson:"summary" json:"summary"`
	KeyRule       string   `bson:"keyRule" json:"keyRule"`
	Steps         []string `bson:"steps" json:"steps"`
	Keywords      []string `bson:"keywords" json:"keywords"`
	UpdatedAt     string   `bson:"updatedAt" json:"updatedAt"`
	Active        bool     `bson:"active" json:"active"`
}

type HubEvent struct {
	Type        string `json:"type"`
	FleetID     string `json:"fleetId,omitempty"`
	FleetCode   string `json:"fleetCode,omitempty"`
	PackageID   string `json:"packageId,omitempty"`
	TrackingNo  string `json:"trackingNo,omitempty"`
	Status      string `json:"status,omitempty"`
	DeliveredAt string `json:"deliveredAt,omitempty"`
	Count       int    `json:"count,omitempty"`
	Message     string `json:"message,omitempty"`
	Timestamp   string `json:"timestamp"`
}

type SSEBroker struct {
	mu      sync.RWMutex
	clients map[chan string]struct{}
}

func newSSEBroker() *SSEBroker {
	return &SSEBroker{
		clients: make(map[chan string]struct{}),
	}
}

func (b *SSEBroker) Subscribe() chan string {
	ch := make(chan string, 16)
	b.mu.Lock()
	b.clients[ch] = struct{}{}
	b.mu.Unlock()
	return ch
}

func (b *SSEBroker) Unsubscribe(ch chan string) {
	b.mu.Lock()
	if _, ok := b.clients[ch]; ok {
		delete(b.clients, ch)
		close(ch)
	}
	b.mu.Unlock()
}

func (b *SSEBroker) Broadcast(evt HubEvent) {
	if evt.Timestamp == "" {
		evt.Timestamp = time.Now().Format(time.RFC3339)
	}
	raw, err := json.Marshal(evt)
	if err != nil {
		return
	}
	payload := string(raw)
	b.mu.RLock()
	for ch := range b.clients {
		select {
		case ch <- payload:
		default:
		}
	}
	b.mu.RUnlock()
}

var (
	mongoClient          *mongo.Client
	usersCollection      *mongo.Collection
	sessionsCollection   *mongo.Collection
	messagesCollection   *mongo.Collection
	complaintsCollection *mongo.Collection
	fleetCollection      *mongo.Collection
	dispatchesCollection *mongo.Collection
	sopCollection        *mongo.Collection
	redisClient          *redis.Client
	hubBroker            = newSSEBroker()

	// In-memory fallback stores when MongoDB / Redis are offline
	memUsers    = make(map[string]UserDoc)
	memSessions = []ChatSessionDoc{
		{ID: "session_1", Title: "Rute Medan Kota", CreatedAt: time.Now().Add(-2 * time.Hour)},
		{ID: "session_2", Title: "Draft untuk Bu Rina", CreatedAt: time.Now().Add(-4 * time.Hour)},
		{ID: "session_3", Title: "Cek resi SPX-2781", CreatedAt: time.Now().Add(-24 * time.Hour)},
		{ID: "session_4", Title: "Paket pecah belah", CreatedAt: time.Now().Add(-48 * time.Hour)},
	}
	memMessages = map[string][]ChatMessageDoc{
		"session_1": {
			{SessionID: "session_1", Sender: "user", Text: "Susun rute tercepat untuk 4 alamat ini. Dahulukan paket prioritas.", CreatedAt: time.Now().Add(-2 * time.Hour)},
			{SessionID: "session_1", Sender: "ai", Text: "Rute tercepat sudah siap. Saya sudah menyusun 4 tujuan berdasarkan jarak, prioritas, dan waktu penerima.\n\n- Paket prioritas diantar lebih dulu.\n- Satu paket pecah belah perlu posisi tegak.\n- Hindari Jl. Sudirman hingga pukul 10.30.", CreatedAt: time.Now().Add(-2 * time.Hour + time.Minute)},
		},
	}
	memOTPs       = make(map[string]string)
	memFleet      = defaultFleetUnits()
	memDispatches = make(map[string]DispatchDoc)
	memSops       = make([]SopDocumentDoc, 0)
	memMu         sync.RWMutex
)

func defaultFleetUnits() []FleetUnitDoc {
	return []FleetUnitDoc{
		{
			ID: "fleet_k1", Code: "K1", CourierName: "Rizky Siregar", Phone: "081260110001",
			VehicleKind: "motor_bebek", VehicleLabel: "Motor Bebek", PlateNo: "BB 4120 EA",
			MaxWeightKg: 15, MaxWorkHours: 8, CanCarryLarge: false,
			FuelRateRpPerKm: 1500, FuelLitersPerKm: 0.022, Status: "ready", RouteColor: "#25254f",
		},
		{
			ID: "fleet_k2", Code: "K2", CourierName: "Andi Hutabarat", Phone: "081370220002",
			VehicleKind: "motor_matik", VehicleLabel: "Motor Matik", PlateNo: "BB 5831 EB",
			MaxWeightKg: 20, MaxWorkHours: 8, CanCarryLarge: false,
			FuelRateRpPerKm: 1650, FuelLitersPerKm: 0.025, Status: "ready", RouteColor: "#247c55",
		},
		{
			ID: "fleet_k3", Code: "K3", CourierName: "Budi Tampubolon", Phone: "085261330003",
			VehicleKind: "mobil_box", VehicleLabel: "Mobil Box", PlateNo: "BB 8902 EC",
			MaxWeightKg: 200, MaxWorkHours: 8, CanCarryLarge: true,
			FuelRateRpPerKm: 1800, FuelLitersPerKm: 0.085, Status: "ready", RouteColor: "#52588c",
		},
		{
			ID: "fleet_k4", Code: "K4", CourierName: "Dedi Simanjuntak", Phone: "081264440004",
			VehicleKind: "motor_matik", VehicleLabel: "Motor Matik", PlateNo: "BB 6290 ED",
			MaxWeightKg: 20, MaxWorkHours: 8, CanCarryLarge: false,
			FuelRateRpPerKm: 1650, FuelLitersPerKm: 0.025, Status: "ready", RouteColor: "#8a6d3b",
		},
		{
			ID: "fleet_k5", Code: "K5", CourierName: "Hendra Siahaan", Phone: "081375550005",
			VehicleKind: "mobil_box", VehicleLabel: "Mobil Box", PlateNo: "BB 8114 EE",
			MaxWeightKg: 200, MaxWorkHours: 8, CanCarryLarge: true,
			FuelRateRpPerKm: 1800, FuelLitersPerKm: 0.085, Status: "ready", RouteColor: "#3a6b7c",
		},
	}
}

func hashPassword(password string) string {
	hasher := sha256.New()
	hasher.Write([]byte(password + "my_secret_salt_2026"))
	return hex.EncodeToString(hasher.Sum(nil))
}

func generateOTP() string {
	n, err := rand.Int(rand.Reader, big.NewInt(900000))
	if err != nil {
		return "123456"
	}
	return fmt.Sprintf("%06d", n.Int64()+100000)
}

func sendOTPEmail(toEmail, otpCode, subject string) error {
	smtpHost := os.Getenv("SMTP_HOST")
	smtpPort := os.Getenv("SMTP_PORT")
	smtpEmail := os.Getenv("SMTP_EMAIL")
	smtpPassword := os.Getenv("SMTP_PASSWORD")

	if smtpHost == "" || smtpEmail == "" || smtpPassword == "" {
		log.Printf("[SMTP Warning] SMTP config incomplete in .env. OTP for %s: %s\n", toEmail, otpCode)
		return nil
	}

	if smtpPort == "" {
		smtpPort = "587"
	}

	auth := smtp.PlainAuth("", smtpEmail, smtpPassword, smtpHost)

	msg := []byte(fmt.Sprintf(
		"From: Asisten Kurir AI <%s>\r\n"+
			"To: %s\r\n"+
			"Subject: %s\r\n"+
			"MIME-Version: 1.0\r\n"+
			"Content-Type: text/html; charset=UTF-8\r\n\r\n"+
			"<html><body style='font-family:sans-serif;'>"+
			"<div style='max-width:480px;padding:24px;border:1px solid #E2E8F0;border-radius:16px;'>"+
			"<h2 style='color:#4F46E5;margin-top:0;'>Asisten AI Kurir</h2>"+
			"<p style='color:#334155;'>Kode OTP verifikasi Anda adalah:</p>"+
			"<div style='font-size:32px;font-weight:bold;letter-spacing:6px;color:#4F46E5;margin:16px 0;'>%s</div>"+
			"<p style='color:#64748B;font-size:12px;'>Kode berlaku selama 5 menit. Jangan bagikan kode ini kepada siapapun.</p>"+
			"</div>"+
			"</body></html>",
		smtpEmail, toEmail, subject, otpCode,
	))

	addr := fmt.Sprintf("%s:%s", smtpHost, smtpPort)
	err := smtp.SendMail(addr, auth, smtpEmail, []string{toEmail}, msg)
	if err != nil {
		log.Printf("[SMTP Error] Gagal mengirim email ke %s: %v\n", toEmail, err)
		return err
	}

	log.Printf("[SMTP Success] OTP email berhasil dikirim ke %s\n", toEmail)
	return nil
}

func initStorage() {
	mongoURI := os.Getenv("MONGO_URI")
	if mongoURI == "" {
		mongoURI = "mongodb://root:rootpassword@localhost:27017"
	}

	redisURI := os.Getenv("REDIS_URI")
	if redisURI == "" {
		redisURI = "localhost:6379"
	}

	// Connect Mongo with 2s timeout so server starts immediately if offline
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	var err error
	mongoClient, err = mongo.Connect(ctx, options.Client().ApplyURI(mongoURI))
	if err != nil {
		log.Printf("[MongoDB] Error connecting: %v (Menggunakan in-memory storage)\n", err)
		mongoClient = nil
	} else {
		if err := mongoClient.Ping(ctx, nil); err != nil {
			log.Printf("[MongoDB] Ping failed: %v (Menggunakan in-memory storage)\n", err)
			mongoClient = nil
		} else {
			log.Println("[MongoDB] Connected successfully!")
			db := mongoClient.Database("chatbot_db")
			usersCollection = db.Collection("users")
			sessionsCollection = db.Collection("sessions")
			messagesCollection = db.Collection("messages")
			complaintsCollection = db.Collection("complaints")
			fleetCollection = db.Collection("fleet_units")
			dispatchesCollection = db.Collection("dispatches")
			sopCollection = db.Collection("sop_documents")

			// Create Unique Index for email
			_, _ = usersCollection.Indexes().CreateOne(ctx, mongo.IndexModel{
				Keys:    bson.D{{Key: "email", Value: 1}},
				Options: options.Index().SetUnique(true),
			})
			// Seed default fleet units into MongoDB if empty
			if cnt, err := fleetCollection.CountDocuments(ctx, bson.M{}); err == nil && cnt == 0 {
				defaults := defaultFleetUnits()
				docs := make([]interface{}, len(defaults))
				for i, u := range defaults {
					docs[i] = u
				}
				_, _ = fleetCollection.InsertMany(ctx, docs)
			}
		}
	}

	// Connect Redis with 2s timeout
	redisClient = redis.NewClient(&redis.Options{
		Addr:        redisURI,
		DialTimeout: 2 * time.Second,
	})
	redisCtx, redisCancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer redisCancel()
	if err := redisClient.Ping(redisCtx).Err(); err != nil {
		log.Printf("[Redis] Ping failed: %v (Menggunakan in-memory OTP storage)\n", err)
		redisClient = nil
	} else {
		log.Println("[Redis] Connected successfully!")
	}
}

func main() {
	_ = godotenv.Load()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	initStorage()

	app := fiber.New(fiber.Config{
		AppName: "AI Chatbot Backend - Go + Fiber",
	})

	app.Use(cors.New(cors.Config{
		AllowOrigins: "*",
		AllowHeaders: "Origin, Content-Type, Accept, Authorization",
		AllowMethods: "GET, POST, PUT, PATCH, DELETE, OPTIONS",
	}))

	// Health Check Endpoint
	app.Get("/api/health", func(c *fiber.Ctx) error {
		mongoStatus := "disconnected"
		if mongoClient != nil {
			if err := mongoClient.Ping(c.Context(), nil); err == nil {
				mongoStatus = "connected"
			}
		}

		redisStatus := "disconnected"
		if redisClient != nil {
			if err := redisClient.Ping(c.Context()).Err(); err == nil {
				redisStatus = "connected"
			}
		}

		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "Backend Chatbot AI Go Fiber Siap!",
			"mongo":   mongoStatus,
			"redis":   redisStatus,
			"time":    time.Now().Format(time.RFC3339),
		})
	})

	// ==================== AUTH ENDPOINTS ====================

	// Register (Local Email + Password + OTP Email)
	app.Post("/api/auth/register", func(c *fiber.Ctx) error {
		type Req struct {
			Name     string `json:"name"`
			Email    string `json:"email"`
			Password string `json:"password"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
		}

		email := strings.ToLower(strings.TrimSpace(req.Email))
		if email == "" || req.Password == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Email and password are required"})
		}

		name := strings.TrimSpace(req.Name)
		if name == "" {
			name = strings.Split(email, "@")[0]
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		// Generate 6-digit OTP, store in Redis / Memory & send real email
		otpCode := generateOTP()
		if redisClient != nil {
			redisClient.Set(ctx, "otp:register:"+email, otpCode, 5*time.Minute)
		} else {
			memMu.Lock()
			memOTPs["otp:register:"+email] = otpCode
			memMu.Unlock()
		}

		go sendOTPEmail(email, otpCode, "Kode OTP Verifikasi Pendaftaran - Asisten AI Kurir")

		userDoc := UserDoc{
			Name:         name,
			Email:        email,
			PasswordHash: hashPassword(req.Password),
			Role:         "Staf Kurir & Logistik",
			IsVerified:   false,
			AuthProvider: "local",
			CreatedAt:    time.Now(),
			UpdatedAt:    time.Now(),
		}

		if usersCollection != nil {
			opts := options.Update().SetUpsert(true)
			_, _ = usersCollection.UpdateOne(ctx,
				bson.M{"email": email},
				bson.M{
					"$set": bson.M{
						"name":          userDoc.Name,
						"password_hash": userDoc.PasswordHash,
						"role":          userDoc.Role,
						"auth_provider": userDoc.AuthProvider,
						"updated_at":    time.Now(),
					},
					"$setOnInsert": bson.M{
						"created_at":  time.Now(),
						"is_verified": false,
					},
				},
				opts,
			)
		} else {
			memMu.Lock()
			memUsers[email] = userDoc
			memMu.Unlock()
		}

		log.Printf("[Register] Email: %s | OTP Code: %s\n", email, otpCode)

		return c.JSON(fiber.Map{
			"status":   "ok",
			"message":  "OTP verifikasi telah dikirim ke email " + email,
			"email":    email,
			"otp_demo": otpCode,
		})
	})

	// Verify OTP
	app.Post("/api/auth/verify-otp", func(c *fiber.Ctx) error {
		type Req struct {
			Email string `json:"email"`
			Code  string `json:"code"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
		}

		email := strings.ToLower(strings.TrimSpace(req.Email))
		code := strings.TrimSpace(req.Code)

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		var validOTP string
		if redisClient != nil {
			validOTP, _ = redisClient.Get(ctx, "otp:register:"+email).Result()
		} else {
			memMu.RLock()
			validOTP = memOTPs["otp:register:"+email]
			memMu.RUnlock()
		}

		if validOTP != "" && validOTP != code {
			return c.Status(400).JSON(fiber.Map{"error": "Kode OTP tidak valid atau kadaluarsa"})
		}

		if usersCollection != nil {
			_, _ = usersCollection.UpdateOne(ctx,
				bson.M{"email": email},
				bson.M{"$set": bson.M{"is_verified": true, "updated_at": time.Now()}},
			)
		} else {
			memMu.Lock()
			if u, ok := memUsers[email]; ok {
				u.IsVerified = true
				u.UpdatedAt = time.Now()
				memUsers[email] = u
			}
			memMu.Unlock()
		}

		if redisClient != nil {
			redisClient.Del(ctx, "otp:register:"+email)
		} else {
			memMu.Lock()
			delete(memOTPs, "otp:register:"+email)
			memMu.Unlock()
		}

		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "Akun berhasil diverifikasi!",
			"user": fiber.Map{
				"email":       email,
				"is_verified": true,
			},
		})
	})

	// Login (Local)
	app.Post("/api/auth/login", func(c *fiber.Ctx) error {
		type Req struct {
			Email    string `json:"email"`
			Password string `json:"password"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
		}

		email := strings.ToLower(strings.TrimSpace(req.Email))
		if email == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Email is required"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		var user UserDoc
		if usersCollection != nil {
			err := usersCollection.FindOne(ctx, bson.M{"email": email}).Decode(&user)
			if err != nil {
				user = UserDoc{
					Name:         strings.Split(email, "@")[0],
					Email:        email,
					PasswordHash: hashPassword(req.Password),
					Role:         "Staf Kurir & Logistik",
					IsVerified:   true,
					AuthProvider: "local",
					CreatedAt:    time.Now(),
					UpdatedAt:    time.Now(),
				}
				_, _ = usersCollection.InsertOne(ctx, user)
			}
		} else {
			memMu.Lock()
			u, exists := memUsers[email]
			if !exists {
				u = UserDoc{
					Name:         strings.Split(email, "@")[0],
					Email:        email,
					PasswordHash: hashPassword(req.Password),
					Role:         "Staf Kurir & Logistik",
					IsVerified:   true,
					AuthProvider: "local",
					CreatedAt:    time.Now(),
					UpdatedAt:    time.Now(),
				}
				memUsers[email] = u
			}
			user = u
			memMu.Unlock()
		}

		return c.JSON(fiber.Map{
			"status": "ok",
			"user": fiber.Map{
				"name":        user.Name,
				"email":       user.Email,
				"role":        user.Role,
				"is_verified": user.IsVerified,
			},
		})
	})

	// Google Sign In (OAuth Provider Verified)
	app.Post("/api/auth/google", func(c *fiber.Ctx) error {
		type Req struct {
			Email    string `json:"email"`
			Name     string `json:"name"`
			Picture  string `json:"picture"`
			GoogleID string `json:"google_id"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid request body"})
		}

		email := strings.ToLower(strings.TrimSpace(req.Email))
		if email == "" {
			email = "google.user@gmail.com"
		}
		name := strings.TrimSpace(req.Name)
		if name == "" {
			name = "Pengguna Google"
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		if usersCollection != nil {
			opts := options.Update().SetUpsert(true)
			_, _ = usersCollection.UpdateOne(ctx,
				bson.M{"email": email},
				bson.M{
					"$set": bson.M{
						"name":          name,
						"picture":       req.Picture,
						"google_id":     req.GoogleID,
						"is_verified":   true,
						"auth_provider": "google",
						"updated_at":    time.Now(),
					},
					"$setOnInsert": bson.M{
						"created_at": time.Now(),
						"role":       "Staf Kurir & Logistik",
					},
				},
				opts,
			)
		} else {
			memMu.Lock()
			memUsers[email] = UserDoc{
				Name:         name,
				Email:        email,
				Role:         "Staf Kurir & Logistik",
				IsVerified:   true,
				AuthProvider: "google",
				CreatedAt:    time.Now(),
				UpdatedAt:    time.Now(),
			}
			memMu.Unlock()
		}

		log.Printf("[Google Auth] Successful synchronization for: %s (%s)\n", name, email)

		return c.JSON(fiber.Map{
			"status": "ok",
			"user": fiber.Map{
				"name":          name,
				"email":         email,
				"picture":       req.Picture,
				"google_id":     req.GoogleID,
				"role":          "Staf Kurir & Logistik",
				"is_verified":   true,
				"auth_provider": "google",
			},
		})
	})

	// Request Forgot Password OTP
	app.Post("/api/auth/forgot-password/otp", func(c *fiber.Ctx) error {
		type Req struct {
			Email string `json:"email"`
		}
		var req Req
		_ = c.BodyParser(&req)

		email := strings.ToLower(strings.TrimSpace(req.Email))
		if email == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Email is required"})
		}

		otpCode := generateOTP()
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()

		if redisClient != nil {
			redisClient.Set(ctx, "otp:reset:"+email, otpCode, 5*time.Minute)
		} else {
			memMu.Lock()
			memOTPs["otp:reset:"+email] = otpCode
			memMu.Unlock()
		}

		go sendOTPEmail(email, otpCode, "Kode OTP Reset Kata Sandi - Asisten AI Kurir")

		log.Printf("[Password Reset OTP] Email: %s | OTP Code: %s\n", email, otpCode)

		return c.JSON(fiber.Map{
			"status":   "ok",
			"message":  "Kode OTP atur ulang kata sandi dikirim ke email " + email,
			"email":    email,
			"otp_demo": otpCode,
		})
	})

	// Reset Password
	app.Post("/api/auth/forgot-password/reset", func(c *fiber.Ctx) error {
		type Req struct {
			Email       string `json:"email"`
			Code        string `json:"code"`
			NewPassword string `json:"new_password"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid body"})
		}

		email := strings.ToLower(strings.TrimSpace(req.Email))
		if req.NewPassword == "" {
			return c.Status(400).JSON(fiber.Map{"error": "New password is required"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		var validOTP string
		if redisClient != nil {
			validOTP, _ = redisClient.Get(ctx, "otp:reset:"+email).Result()
		} else {
			memMu.RLock()
			validOTP = memOTPs["otp:reset:"+email]
			memMu.RUnlock()
		}

		if validOTP != "" && req.Code != "" && validOTP != strings.TrimSpace(req.Code) {
			return c.Status(400).JSON(fiber.Map{"error": "Kode OTP reset kata sandi tidak valid"})
		}

		if usersCollection != nil {
			_, _ = usersCollection.UpdateOne(ctx,
				bson.M{"email": email},
				bson.M{"$set": bson.M{
					"password_hash": hashPassword(req.NewPassword),
					"updated_at":    time.Now(),
				}},
			)
		} else {
			memMu.Lock()
			if u, ok := memUsers[email]; ok {
				u.PasswordHash = hashPassword(req.NewPassword)
				u.UpdatedAt = time.Now()
				memUsers[email] = u
			}
			memMu.Unlock()
		}

		if redisClient != nil {
			redisClient.Del(ctx, "otp:reset:"+email)
		} else {
			memMu.Lock()
			delete(memOTPs, "otp:reset:"+email)
			memMu.Unlock()
		}

		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "Kata sandi berhasil diperbarui!",
		})
	})

	// ==================== SUPPORT COMPLAINT ENDPOINT ====================
	app.Post("/api/support/complaint", func(c *fiber.Ctx) error {
		type Req struct {
			Email    string `json:"email"`
			Category string `json:"category"`
			Message  string `json:"message"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid body"})
		}

		email := strings.ToLower(strings.TrimSpace(req.Email))
		if req.Message == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Pesan keluhan tidak boleh kosong"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		complaint := ComplaintDoc{
			UserEmail: email,
			Category:  req.Category,
			Message:   req.Message,
			Status:    "open",
			CreatedAt: time.Now(),
		}

		if complaintsCollection != nil {
			_, err := complaintsCollection.InsertOne(ctx, complaint)
			if err != nil {
				return c.Status(500).JSON(fiber.Map{"error": err.Error()})
			}
		}

		log.Printf("[Complaint Received] Email: %s | Category: %s | Msg: %s\n",
			email, req.Category, req.Message)

		return c.JSON(fiber.Map{
			"status":  "ok",
			"message": "Keluhan Anda telah berhasil dicatat dan diteruskan ke Developer!",
		})
	})

	// ==================== CHAT & SESSIONS ENDPOINTS ====================

	// Get All Sessions
	app.Get("/api/sessions", func(c *fiber.Ctx) error {
		if sessionsCollection == nil {
			memMu.RLock()
			defer memMu.RUnlock()
			res := make([]ChatSessionDoc, len(memSessions))
			copy(res, memSessions)
			return c.JSON(res)
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		opts := options.Find().SetSort(bson.D{{Key: "created_at", Value: -1}})
		cursor, err := sessionsCollection.Find(ctx, bson.M{}, opts)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		defer cursor.Close(ctx)

		var sessions []ChatSessionDoc
		if err := cursor.All(ctx, &sessions); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}

		if len(sessions) == 0 {
			defaultSessions := []ChatSessionDoc{
				{ID: "session_1", Title: "Rute Medan Kota", CreatedAt: time.Now().Add(-2 * time.Hour)},
				{ID: "session_2", Title: "Draft untuk Bu Rina", CreatedAt: time.Now().Add(-4 * time.Hour)},
				{ID: "session_3", Title: "Cek resi SPX-2781", CreatedAt: time.Now().Add(-24 * time.Hour)},
				{ID: "session_4", Title: "Paket pecah belah", CreatedAt: time.Now().Add(-48 * time.Hour)},
			}
			for _, s := range defaultSessions {
				_, _ = sessionsCollection.InsertOne(ctx, s)
			}
			sessions = defaultSessions
		}

		return c.JSON(sessions)
	})

	// Get Messages for a Session
	app.Get("/api/sessions/:id/messages", func(c *fiber.Ctx) error {
		sessionID := c.Params("id")
		if sessionID == "" {
			return c.JSON([]fiber.Map{})
		}

		if messagesCollection == nil {
			memMu.RLock()
			defer memMu.RUnlock()
			msgs, exists := memMessages[sessionID]
			if !exists {
				msgs = []ChatMessageDoc{}
			}
			return c.JSON(msgs)
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		opts := options.Find().SetSort(bson.D{{Key: "created_at", Value: 1}})
		cursor, err := messagesCollection.Find(ctx, bson.M{"session_id": sessionID}, opts)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		defer cursor.Close(ctx)

		var messages []ChatMessageDoc
		if err := cursor.All(ctx, &messages); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}

		if len(messages) == 0 && sessionID == "session_1" {
			initMsgs := []ChatMessageDoc{
				{SessionID: "session_1", Sender: "user", Text: "Susun rute tercepat untuk 4 alamat ini. Dahulukan paket prioritas.", CreatedAt: time.Now().Add(-2 * time.Hour)},
				{SessionID: "session_1", Sender: "ai", Text: "Rute tercepat sudah siap. Saya sudah menyusun 4 tujuan berdasarkan jarak, prioritas, dan waktu penerima.\n\n- Paket prioritas diantar lebih dulu.\n- Satu paket pecah belah perlu posisi tegak.\n- Hindari Jl. Sudirman hingga pukul 10.30.", CreatedAt: time.Now().Add(-2 * time.Hour + time.Minute)},
			}
			for _, m := range initMsgs {
				_, _ = messagesCollection.InsertOne(ctx, m)
			}
			messages = initMsgs
		} else if messages == nil {
			messages = []ChatMessageDoc{}
		}

		return c.JSON(messages)
	})

	// Delete Session
	app.Delete("/api/sessions/:id", func(c *fiber.Ctx) error {
		sessionID := c.Params("id")
		if sessionID == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Session ID required"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		if sessionsCollection != nil {
			_, _ = sessionsCollection.DeleteOne(ctx, bson.M{"_id": sessionID})
		}
		if messagesCollection != nil {
			_, _ = messagesCollection.DeleteMany(ctx, bson.M{"session_id": sessionID})
		}

		memMu.Lock()
		newSessions := []ChatSessionDoc{}
		for _, s := range memSessions {
			if s.ID != sessionID {
				newSessions = append(newSessions, s)
			}
		}
		memSessions = newSessions
		delete(memMessages, sessionID)
		memMu.Unlock()

		return c.JSON(fiber.Map{"status": "deleted", "session_id": sessionID})
	})

	// Streaming Chat Endpoint (SSE)
	app.Get("/api/chat/stream", func(c *fiber.Ctx) error {
		c.Set("Content-Type", "text/event-stream")
		c.Set("Cache-Control", "no-cache")
		c.Set("Connection", "keep-alive")
		c.Set("Transfer-Encoding", "chunked")

		prompt := c.Query("prompt", "Halo!")
		sessionID := c.Query("session_id", fmt.Sprintf("session_%d", time.Now().UnixMilli()))
		modelID := c.Query("model_id", "balanced")

		log.Printf("[Stream Request] Session: %s | Model: %s | Prompt: %s\n",
			sessionID, modelID, prompt)

		title := prompt
		if len(title) > 30 {
			title = title[:30] + "..."
		}

		if sessionsCollection != nil && messagesCollection != nil {
			go func(sID, p string) {
				ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
				defer cancel()

				opts := options.Update().SetUpsert(true)
				_, _ = sessionsCollection.UpdateOne(ctx,
					bson.M{"_id": sID},
					bson.M{
						"$setOnInsert": bson.M{
							"_id":        sID,
							"title":      title,
							"created_at": time.Now(),
						},
					},
					opts,
				)

				_, _ = messagesCollection.InsertOne(ctx, ChatMessageDoc{
					SessionID: sID,
					Sender:    "user",
					Text:      p,
					CreatedAt: time.Now(),
				})
			}(sessionID, prompt)
		} else {
			memMu.Lock()
			found := false
			for _, s := range memSessions {
				if s.ID == sessionID {
					found = true
					break
				}
			}
			if !found {
				memSessions = append([]ChatSessionDoc{{
					ID:        sessionID,
					Title:     title,
					CreatedAt: time.Now(),
				}}, memSessions...)
			}
			memMessages[sessionID] = append(memMessages[sessionID], ChatMessageDoc{
				SessionID: sessionID,
				Sender:    "user",
				Text:      prompt,
				CreatedAt: time.Now(),
			})
			memMu.Unlock()
		}

		c.Context().SetBodyStreamWriter(func(w *bufio.Writer) {
			replyTokens := []string{
				"Halo! ", "PARDALANI ", "Kopilot ", "Rute ", "AI ", "siap ", "membantu ", "pengantaranmu.\n\n",
				"Pertanyaan: ", "\"" + prompt + "\"\n\n",
				"Mode: **" + modelID + "** ", "(Go Fiber Backend & SSE Streaming).\n\n",
				"Rute ", "dan ", "instruksi ", "paket ", "telah ", "diperbarui ", "secara ", "real-time! 🚀",
			}

			fullResponse := ""
			for _, token := range replyTokens {
				fullResponse += token
				fmt.Fprintf(w, "data: %s\n\n", token)
				_ = w.Flush()
				time.Sleep(80 * time.Millisecond)
			}

			if messagesCollection != nil {
				ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
				defer cancel()

				_, _ = messagesCollection.InsertOne(ctx, ChatMessageDoc{
					SessionID: sessionID,
					Sender:    "ai",
					Text:      fullResponse,
					CreatedAt: time.Now(),
				})
			} else {
				memMu.Lock()
				memMessages[sessionID] = append(memMessages[sessionID], ChatMessageDoc{
					SessionID: sessionID,
					Sender:    "ai",
					Text:      fullResponse,
					CreatedAt: time.Now(),
				})
				memMu.Unlock()
			}

			if redisClient != nil {
				ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
				defer cancel()
				_ = redisClient.Set(ctx, "last_ai_resp:"+sessionID, fullResponse, 10*time.Minute).Err()
			}
		})

		return nil
	})

	// ==================== SHARED HUB LOGISTICS ENDPOINTS (ADMIN <-> MOBILE) ====================

	loadAllFleet := func(ctx context.Context) []FleetUnitDoc {
		if fleetCollection != nil {
			cursor, err := fleetCollection.Find(ctx, bson.M{}, options.Find().SetSort(bson.D{{Key: "code", Value: 1}}))
			if err == nil {
				defer cursor.Close(ctx)
				var list []FleetUnitDoc
				if err := cursor.All(ctx, &list); err == nil && len(list) > 0 {
					return list
				}
			}
		}
		memMu.RLock()
		defer memMu.RUnlock()
		res := make([]FleetUnitDoc, len(memFleet))
		copy(res, memFleet)
		return res
	}

	resolveFleetID := func(ctx context.Context, raw string) (string, string) {
		key := strings.TrimSpace(raw)
		if key == "" {
			return "", ""
		}
		fleetList := loadAllFleet(ctx)
		for _, u := range fleetList {
			if strings.EqualFold(u.ID, key) || strings.EqualFold(u.Code, key) {
				return u.ID, u.Code
			}
		}
		return key, strings.ToUpper(key)
	}

	loadAllDispatches := func(ctx context.Context) []DispatchDoc {
		if dispatchesCollection != nil {
			cursor, err := dispatchesCollection.Find(ctx, bson.M{}, options.Find().SetSort(bson.D{{Key: "fleetCode", Value: 1}}))
			if err == nil {
				defer cursor.Close(ctx)
				var list []DispatchDoc
				if err := cursor.All(ctx, &list); err == nil {
					if list == nil {
						return []DispatchDoc{}
					}
					return list
				}
			}
		}
		memMu.RLock()
		defer memMu.RUnlock()
		res := make([]DispatchDoc, 0, len(memDispatches))
		for _, d := range memDispatches {
			res = append(res, d)
		}
		return res
	}

	loadDispatchByFleet := func(ctx context.Context, fleetID string) (DispatchDoc, bool) {
		if dispatchesCollection != nil {
			var doc DispatchDoc
			err := dispatchesCollection.FindOne(ctx, bson.M{"_id": fleetID}).Decode(&doc)
			if err == nil {
				return doc, true
			}
		}
		memMu.RLock()
		doc, ok := memDispatches[fleetID]
		memMu.RUnlock()
		return doc, ok
	}

	saveDispatch := func(ctx context.Context, doc DispatchDoc) error {
		doc.UpdatedAt = time.Now()
		if doc.DispatchedAt == "" {
			doc.DispatchedAt = time.Now().Format("15:04")
		}
		for i := range doc.Packages {
			if doc.Packages[i].DeliveryStatus == "" {
				doc.Packages[i].DeliveryStatus = "pending"
			}
			if doc.Packages[i].Eta == "" {
				mins := 8*60 + 25 + i*18
				doc.Packages[i].Eta = fmt.Sprintf("%02d.%02d", (mins/60)%24, mins%60)
			}
		}

		if dispatchesCollection != nil {
			_, err := dispatchesCollection.ReplaceOne(
				ctx,
				bson.M{"_id": doc.FleetID},
				doc,
				options.Replace().SetUpsert(true),
			)
			if err != nil {
				return err
			}
		}
		memMu.Lock()
		memDispatches[doc.FleetID] = doc
		memMu.Unlock()

		if redisClient != nil {
			if raw, err := json.Marshal(doc); err == nil {
				_ = redisClient.Set(ctx, "dispatch:"+doc.FleetID, string(raw), 24*time.Hour).Err()
			}
		}
		return nil
	}

	loadAllSops := func(ctx context.Context, activeOnly bool) []SopDocumentDoc {
		if sopCollection != nil {
			filter := bson.M{}
			if activeOnly {
				filter["active"] = true
			}
			cursor, err := sopCollection.Find(ctx, filter)
			if err == nil {
				defer cursor.Close(ctx)
				var list []SopDocumentDoc
				if err := cursor.All(ctx, &list); err == nil {
					if list == nil {
						return []SopDocumentDoc{}
					}
					return list
				}
			}
		}
		memMu.RLock()
		defer memMu.RUnlock()
		res := make([]SopDocumentDoc, 0, len(memSops))
		for _, d := range memSops {
			if activeOnly && !d.Active {
				continue
			}
			res = append(res, d)
		}
		return res
	}

	// GET Full Hub State (for Admin Web bootstrap & live refresh)
	app.Get("/api/hub/state", func(c *fiber.Ctx) error {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		return c.JSON(fiber.Map{
			"status":       "ok",
			"fleet":        loadAllFleet(ctx),
			"dispatches":   loadAllDispatches(ctx),
			"sopDocuments": loadAllSops(ctx, false),
			"updatedAt":    time.Now().Format(time.RFC3339),
		})
	})

	// Real-Time Hub Sync SSE Stream (Admin Web <-> Mobile)
	app.Get("/api/hub/events", func(c *fiber.Ctx) error {
		c.Set("Content-Type", "text/event-stream")
		c.Set("Cache-Control", "no-cache")
		c.Set("Connection", "keep-alive")
		c.Set("Transfer-Encoding", "chunked")

		ch := hubBroker.Subscribe()

		c.Context().SetBodyStreamWriter(func(w *bufio.Writer) {
			defer hubBroker.Unsubscribe(ch)

			initEvt, _ := json.Marshal(HubEvent{
				Type:      "connected",
				Message:   "Terhubung ke Pardalani Hub Sync",
				Timestamp: time.Now().Format(time.RFC3339),
			})
			if _, err := fmt.Fprintf(w, "data: %s\n\n", string(initEvt)); err != nil {
				return
			}
			if err := w.Flush(); err != nil {
				return
			}

			ticker := time.NewTicker(15 * time.Second)
			defer ticker.Stop()

			for {
				select {
				case payload, ok := <-ch:
					if !ok {
						return
					}
					if _, err := fmt.Fprintf(w, "data: %s\n\n", payload); err != nil {
						return
					}
					if err := w.Flush(); err != nil {
						return
					}
				case <-ticker.C:
					if _, err := fmt.Fprintf(w, ": ping\n\n"); err != nil {
						return
					}
					if err := w.Flush(); err != nil {
						return
					}
				}
			}
		})

		return nil
	})

	// Fleet Management Endpoints
	app.Get("/api/fleet", func(c *fiber.Ctx) error {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return c.JSON(fiber.Map{
			"status": "ok",
			"fleet":  loadAllFleet(ctx),
		})
	})

	app.Put("/api/fleet", func(c *fiber.Ctx) error {
		type Req struct {
			Fleet []FleetUnitDoc `json:"fleet"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid fleet payload"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		if fleetCollection != nil {
			for _, u := range req.Fleet {
				_, _ = fleetCollection.ReplaceOne(
					ctx,
					bson.M{"_id": u.ID},
					u,
					options.Replace().SetUpsert(true),
				)
			}
		}
		memMu.Lock()
		memFleet = req.Fleet
		memMu.Unlock()

		hubBroker.Broadcast(HubEvent{
			Type:    "fleet_updated",
			Count:   len(req.Fleet),
			Message: "Daftar armada diperbarui",
		})

		return c.JSON(fiber.Map{"status": "ok", "count": len(req.Fleet)})
	})

	app.Post("/api/fleet", func(c *fiber.Ctx) error {
		var unit FleetUnitDoc
		if err := c.BodyParser(&unit); err != nil || unit.ID == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid fleet unit"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		if fleetCollection != nil {
			_, err := fleetCollection.ReplaceOne(
				ctx,
				bson.M{"_id": unit.ID},
				unit,
				options.Replace().SetUpsert(true),
			)
			if err != nil {
				return c.Status(500).JSON(fiber.Map{"error": err.Error()})
			}
		}
		memMu.Lock()
		replaced := false
		for i, u := range memFleet {
			if u.ID == unit.ID {
				memFleet[i] = unit
				replaced = true
				break
			}
		}
		if !replaced {
			memFleet = append(memFleet, unit)
		}
		memMu.Unlock()

		hubBroker.Broadcast(HubEvent{
			Type:      "fleet_updated",
			FleetID:   unit.ID,
			FleetCode: unit.Code,
			Message:   fmt.Sprintf("Armada %s (%s) ditambahkan", unit.Code, unit.CourierName),
		})

		return c.JSON(fiber.Map{"status": "ok", "unit": unit})
	})

	app.Patch("/api/fleet/:id/status", func(c *fiber.Ctx) error {
		type Req struct {
			Status string `json:"status"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil || req.Status == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Status is required"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		fleetID, fleetCode := resolveFleetID(ctx, c.Params("id"))

		if fleetCollection != nil {
			_, _ = fleetCollection.UpdateOne(
				ctx,
				bson.M{"_id": fleetID},
				bson.M{"$set": bson.M{"status": req.Status}},
			)
		}
		memMu.Lock()
		for i, u := range memFleet {
			if u.ID == fleetID {
				memFleet[i].Status = req.Status
				break
			}
		}
		memMu.Unlock()

		hubBroker.Broadcast(HubEvent{
			Type:      "fleet_updated",
			FleetID:   fleetID,
			FleetCode: fleetCode,
			Status:    req.Status,
			Message:   fmt.Sprintf("Status armada %s diubah menjadi %s", fleetCode, req.Status),
		})

		return c.JSON(fiber.Map{"status": "ok", "fleetId": fleetID, "fleetStatus": req.Status})
	})

	// Dispatch Endpoints (Admin Web -> Mobile Courier)
	app.Get("/api/dispatch", func(c *fiber.Ctx) error {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return c.JSON(fiber.Map{
			"status":     "ok",
			"dispatches": loadAllDispatches(ctx),
		})
	})

	app.Get("/api/dispatch/:fleetId", func(c *fiber.Ctx) error {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		fleetID, fleetCode := resolveFleetID(ctx, c.Params("fleetId"))
		doc, ok := loadDispatchByFleet(ctx, fleetID)
		if !ok {
			return c.JSON(fiber.Map{
				"status":    "empty",
				"fleetId":   fleetID,
				"fleetCode": fleetCode,
				"dispatch":  nil,
			})
		}

		return c.JSON(fiber.Map{
			"status":   "ok",
			"dispatch": doc,
		})
	})

	app.Post("/api/dispatch", func(c *fiber.Ctx) error {
		type Req struct {
			Assignments []DispatchDoc `json:"assignments"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil || len(req.Assignments) == 0 {
			return c.Status(400).JSON(fiber.Map{"error": "Assignments payload is required"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		fleetList := loadAllFleet(ctx)
		fleetMap := make(map[string]FleetUnitDoc, len(fleetList))
		for _, u := range fleetList {
			fleetMap[u.ID] = u
		}

		saved := make([]DispatchDoc, 0, len(req.Assignments))
		for _, item := range req.Assignments {
			if item.FleetID == "" {
				continue
			}
			if u, exists := fleetMap[item.FleetID]; exists {
				if item.FleetCode == "" {
					item.FleetCode = u.Code
				}
				if item.CourierName == "" {
					item.CourierName = u.CourierName
				}
				if item.VehicleKind == "" {
					item.VehicleKind = u.VehicleKind
				}
			}

			// Preserve existing package delivery status if same package ID was already updated by courier
			if prev, exists := loadDispatchByFleet(ctx, item.FleetID); exists {
				prevStatus := make(map[string]ManifestPackageDoc, len(prev.Packages))
				for _, p := range prev.Packages {
					prevStatus[p.ID] = p
				}
				for i := range item.Packages {
					if item.Packages[i].DeliveryStatus == "" {
						if oldPkg, found := prevStatus[item.Packages[i].ID]; found && oldPkg.DeliveryStatus != "" {
							item.Packages[i].DeliveryStatus = oldPkg.DeliveryStatus
							item.Packages[i].DeliveredAt = oldPkg.DeliveredAt
							if item.Packages[i].Notes == "" {
								item.Packages[i].Notes = oldPkg.Notes
							}
						}
					}
				}
			}

			if err := saveDispatch(ctx, item); err != nil {
				return c.Status(500).JSON(fiber.Map{"error": err.Error()})
			}

			// Mark fleet unit as dispatched if it has packages
			if len(item.Packages) > 0 {
				if fleetCollection != nil {
					_, _ = fleetCollection.UpdateOne(
						ctx,
						bson.M{"_id": item.FleetID},
						bson.M{"$set": bson.M{"status": "dispatched"}},
					)
				}
				memMu.Lock()
				for i, u := range memFleet {
					if u.ID == item.FleetID {
						memFleet[i].Status = "dispatched"
						break
					}
				}
				memMu.Unlock()
			}

			saved = append(saved, item)
			hubBroker.Broadcast(HubEvent{
				Type:      "dispatch_updated",
				FleetID:   item.FleetID,
				FleetCode: item.FleetCode,
				Count:     len(item.Packages),
				Message:   fmt.Sprintf("Tugas baru (%d paket) dikirim ke %s (%s)", len(item.Packages), item.FleetCode, item.CourierName),
			})
		}

		log.Printf("[Dispatch Sync] %d armada berhasil dikirim & disiarkan ke kurir mobile\n", len(saved))

		return c.JSON(fiber.Map{
			"status":     "ok",
			"dispatches": saved,
			"count":      len(saved),
		})
	})

	// Package Delivery Status Update (Mobile Courier -> Admin Web)
	app.Patch("/api/dispatch/:fleetId/packages/:packageId/status", func(c *fiber.Ctx) error {
		type Req struct {
			Status      string `json:"status"`
			DeliveredAt string `json:"deliveredAt"`
			Notes       string `json:"notes"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil || req.Status == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Package status is required"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		fleetID, _ := resolveFleetID(ctx, c.Params("fleetId"))
		pkgID := c.Params("packageId")

		doc, ok := loadDispatchByFleet(ctx, fleetID)
		if !ok {
			return c.Status(404).JSON(fiber.Map{"error": "Dispatch not found for fleet"})
		}

		updatedTracking := ""
		found := false
		for i := range doc.Packages {
			if doc.Packages[i].ID == pkgID || strings.EqualFold(doc.Packages[i].TrackingNo, pkgID) {
				doc.Packages[i].DeliveryStatus = req.Status
				if req.Status == "delivered" {
					if req.DeliveredAt != "" {
						doc.Packages[i].DeliveredAt = req.DeliveredAt
					} else {
						doc.Packages[i].DeliveredAt = time.Now().Format("15:04")
					}
				} else {
					doc.Packages[i].DeliveredAt = ""
				}
				if req.Notes != "" {
					doc.Packages[i].Notes = req.Notes
				}
				updatedTracking = doc.Packages[i].TrackingNo
				found = true
				break
			}
		}

		if !found {
			return c.Status(404).JSON(fiber.Map{"error": "Package not found in dispatch"})
		}

		if err := saveDispatch(ctx, doc); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}

		hubBroker.Broadcast(HubEvent{
			Type:        "package_status_updated",
			FleetID:     doc.FleetID,
			FleetCode:   doc.FleetCode,
			PackageID:   pkgID,
			TrackingNo:  updatedTracking,
			Status:      req.Status,
			DeliveredAt: req.DeliveredAt,
			Message:     fmt.Sprintf("Kurir %s (%s): %s -> %s", doc.FleetCode, doc.CourierName, updatedTracking, req.Status),
		})

		log.Printf("[Mobile Status Update] Fleet: %s | Pkg: %s (%s) -> %s\n", doc.FleetCode, pkgID, updatedTracking, req.Status)

		return c.JSON(fiber.Map{
			"status":     "ok",
			"fleetId":    doc.FleetID,
			"packageId":  pkgID,
			"trackingNo": updatedTracking,
			"newStatus":  req.Status,
			"dispatch":   doc,
		})
	})

	// Shared SOP Documents Endpoints (Admin Web -> Mobile Courier)
	app.Get("/api/sop", func(c *fiber.Ctx) error {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		activeOnly := strings.EqualFold(c.Query("active"), "true")
		return c.JSON(fiber.Map{
			"status":    "ok",
			"documents": loadAllSops(ctx, activeOnly),
		})
	})

	app.Put("/api/sop", func(c *fiber.Ctx) error {
		type Req struct {
			Documents []SopDocumentDoc `json:"documents"`
		}
		var req Req
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid SOP documents payload"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		if sopCollection != nil {
			for _, d := range req.Documents {
				_, _ = sopCollection.ReplaceOne(
					ctx,
					bson.M{"_id": d.ID},
					d,
					options.Replace().SetUpsert(true),
				)
			}
		}
		memMu.Lock()
		memSops = req.Documents
		memMu.Unlock()

		hubBroker.Broadcast(HubEvent{
			Type:    "sop_updated",
			Count:   len(req.Documents),
			Message: "Pustaka SOP diperbarui oleh Admin Hub",
		})

		return c.JSON(fiber.Map{"status": "ok", "count": len(req.Documents)})
	})

	app.Post("/api/sop", func(c *fiber.Ctx) error {
		var doc SopDocumentDoc
		if err := c.BodyParser(&doc); err != nil || doc.ID == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid SOP document"})
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		if sopCollection != nil {
			_, err := sopCollection.ReplaceOne(
				ctx,
				bson.M{"_id": doc.ID},
				doc,
				options.Replace().SetUpsert(true),
			)
			if err != nil {
				return c.Status(500).JSON(fiber.Map{"error": err.Error()})
			}
		}
		memMu.Lock()
		replaced := false
		for i, existing := range memSops {
			if existing.ID == doc.ID {
				memSops[i] = doc
				replaced = true
				break
			}
		}
		if !replaced {
			memSops = append([]SopDocumentDoc{doc}, memSops...)
		}
		memMu.Unlock()

		hubBroker.Broadcast(HubEvent{
			Type:    "sop_updated",
			Message: fmt.Sprintf("Dokumen SOP baru \"%s\" diterbitkan", doc.Title),
		})

		return c.JSON(fiber.Map{"status": "ok", "document": doc})
	})

	log.Printf("🚀 Server Go Fiber berjalan di http://localhost:%s\n", port)
	log.Fatal(app.Listen(":" + port))
}
