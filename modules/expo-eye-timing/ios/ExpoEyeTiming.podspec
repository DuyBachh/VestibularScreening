Pod::Spec.new do |s|
  s.name = 'ExpoEyeTiming'
  s.version = '1.0.0'
  s.summary = 'iOS camera and stimulus timing probe'
  s.description = 'Measures frame timestamps and stimulus requests on one host clock.'
  s.homepage = 'https://github.com/DuyBachh/VestibularScreening'
  s.license = { :type => 'MIT' }
  s.author = { 'VestibularScreening' => '' }
  s.source = { :git => 'https://github.com/DuyBachh/VestibularScreening.git' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.static_framework = true
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
