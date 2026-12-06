# Usuario de prueba para desarrollo local. No se crea en producción.
if Rails.env.development?
  User.find_or_create_by!(email_address: "demo@example.com") do |user|
    user.password = "demo12345"
  end
  puts "Usuario de prueba: demo@example.com / demo12345"
end
